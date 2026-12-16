-- Solo firms and Managing Partner / Firm Admin: auto-approve expenses on create.
-- Delete unbilled expenses; manual billing can attach selected approved expenses.

create or replace function public.expense_auto_approve_on_create(p_firm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    (
      select count(*)::int
      from public.firm_memberships fm
      where fm.firm_id = p_firm_id
        and fm.status = 'active'
    ) = 1
    or exists (
      select 1
      from public.firm_memberships fm
      join public.membership_roles fmr on fmr.membership_id = fm.id
      join public.roles r on r.id = fmr.role_id
      where fm.firm_id = p_firm_id
        and fm.user_id = auth.uid()
        and fm.status = 'active'
        and r.code in ('managing_partner', 'firm_admin')
    );
$$;

grant execute on function public.expense_auto_approve_on_create(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- create_expense — auto-approve when workflow allows
-- ---------------------------------------------------------------------------

create or replace function public.create_expense(
  p_firm_id uuid,
  p_matter_id uuid,
  p_description text,
  p_amount numeric,
  p_expense_date date default current_date,
  p_vendor text default null,
  p_category_id uuid default null,
  p_billable boolean default true,
  p_currency char(3) default null,
  p_receipt_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_currency char(3);
  v_id uuid;
  v_status public.expense_status;
  v_auto boolean;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if not public.has_permission(p_firm_id, 'expense.create') then raise exception 'missing_expense_create'; end if;
  if not public.user_can_access_matter(p_firm_id, p_matter_id) then raise exception 'matter_access_denied'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount'; end if;
  if nullif(trim(coalesce(p_description, '')), '') is null then raise exception 'missing_description'; end if;

  if p_currency is not null then
    v_currency := public.normalize_currency_code(p_currency::text);
  else
    select public.normalize_currency_code(default_currency::text) into v_currency from public.firms where id = p_firm_id;
  end if;

  v_auto := public.expense_auto_approve_on_create(p_firm_id);
  v_status := case when v_auto then 'approved'::public.expense_status else 'draft'::public.expense_status end;

  insert into public.expenses (
    firm_id, matter_id, category_id, expense_date, vendor, description,
    amount, currency, billable, status, receipt_reference, created_by
  ) values (
    p_firm_id, p_matter_id, p_category_id, coalesce(p_expense_date, current_date),
    nullif(trim(coalesce(p_vendor, '')), ''),
    trim(p_description),
    round(p_amount, 2), v_currency, coalesce(p_billable, true), v_status,
    nullif(trim(coalesce(p_receipt_reference, '')), ''),
    v_user
  ) returning id into v_id;

  perform public.log_audit_event(
    p_firm_id, 'expense.created', 'expense', v_id,
    jsonb_build_object('matter_id', p_matter_id, 'auto_approved', v_auto)
  );
  return v_id;
end;
$$;

grant execute on function public.create_expense(uuid, uuid, text, numeric, date, text, uuid, boolean, char, text) to authenticated;

-- ---------------------------------------------------------------------------
-- delete_expense — unbilled draft or approved (per rules)
-- ---------------------------------------------------------------------------

create or replace function public.delete_expense(p_firm_id uuid, p_expense_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_exp public.expenses%rowtype;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if not public.has_permission(p_firm_id, 'expense.create') then raise exception 'missing_expense_create'; end if;
  if not public.user_can_access_expense(p_firm_id, p_expense_id) then raise exception 'expense_access_denied'; end if;

  select * into v_exp from public.expenses where id = p_expense_id and firm_id = p_firm_id for update;
  if not found then raise exception 'expense_not_found'; end if;
  if v_exp.invoice_line_id is not null then raise exception 'expense_invoiced'; end if;

  if v_exp.status = 'draft' then
    null;
  elsif v_exp.status = 'approved' then
    if not public.has_permission(p_firm_id, 'expense.approve')
       and not (v_exp.created_by = v_user and public.expense_auto_approve_on_create(p_firm_id)) then
      raise exception 'expense_delete_denied';
    end if;
  else
    raise exception 'expense_not_deletable';
  end if;

  delete from public.expenses where id = p_expense_id;

  perform public.log_audit_event(p_firm_id, 'expense.deleted', 'expense', p_expense_id, '{}'::jsonb);
end;
$$;

grant execute on function public.delete_expense(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- create_draft_invoice_manual — optional billable expense selection
-- ---------------------------------------------------------------------------

drop function if exists public.create_draft_invoice_manual(uuid, uuid, char, jsonb, boolean, date, text);

create or replace function public.create_draft_invoice_manual(
  p_firm_id uuid,
  p_matter_id uuid,
  p_currency char(3),
  p_lines jsonb,
  p_vat_included boolean default false,
  p_due_date date default null,
  p_notes text default null,
  p_expense_ids uuid[] default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_matter public.matters%rowtype;
  v_invoice_id uuid;
  v_currency char(3);
  v_subtotal numeric(18, 2) := 0;
  v_tax numeric(18, 2) := 0;
  v_line jsonb;
  v_desc text;
  v_qty numeric;
  v_unit numeric;
  v_line_total numeric;
  v_sort int := 0;
  v_expense_ids uuid[];
  v_requested int;
  v_found int;
  v_ex record;
  v_line_id uuid;
begin
  if not public.has_permission(p_firm_id, 'billing.create') then raise exception 'missing_billing_create'; end if;
  if not public.user_can_access_matter(p_firm_id, p_matter_id) then raise exception 'matter_access_denied'; end if;

  v_currency := public.normalize_currency_code(p_currency::text);
  v_expense_ids := coalesce(p_expense_ids, array[]::uuid[]);
  v_requested := cardinality(v_expense_ids);

  if (p_lines is null or jsonb_array_length(p_lines) = 0) and v_requested = 0 then
    raise exception 'no_lines';
  end if;

  select * into v_matter from public.matters where id = p_matter_id and firm_id = p_firm_id;
  if not found then raise exception 'matter_not_found'; end if;

  if p_lines is not null then
    for v_line in select * from jsonb_array_elements(p_lines)
    loop
      v_desc := trim(coalesce(v_line->>'description', ''));
      if v_desc = '' then continue; end if;
      v_qty := greatest(coalesce((v_line->>'quantity')::numeric, 1), 0.0001);
      v_unit := greatest(coalesce((v_line->>'unit_price')::numeric, 0), 0);
      v_line_total := round(v_qty * v_unit, 2);
      v_subtotal := v_subtotal + v_line_total;
    end loop;
  end if;

  if v_requested > 0 then
    select count(*)::int, coalesce(sum(ex.amount), 0)
    into v_found, v_line_total
    from public.expenses ex
    where ex.id = any(v_expense_ids)
      and ex.firm_id = p_firm_id
      and ex.matter_id = p_matter_id
      and ex.billable
      and ex.status = 'approved'
      and ex.invoice_line_id is null
      and ex.currency = v_currency;

    if v_found <> v_requested then
      raise exception 'invalid_expense_selection';
    end if;

    v_subtotal := v_subtotal + v_line_total;
  end if;

  if v_subtotal <= 0 then raise exception 'invalid_total'; end if;

  if coalesce(p_vat_included, false) then
    v_tax := round(v_subtotal * 0.12, 2);
  end if;

  insert into public.invoices (
    firm_id, matter_id, client_contact_id, status, currency,
    subtotal, tax_amount, total, due_date, notes, created_by
  ) values (
    p_firm_id, p_matter_id, v_matter.client_contact_id, 'draft', v_currency,
    v_subtotal, v_tax, v_subtotal + v_tax, p_due_date, nullif(trim(coalesce(p_notes, '')), ''), auth.uid()
  )
  returning id into v_invoice_id;

  if p_lines is not null then
    for v_line in select * from jsonb_array_elements(p_lines)
    loop
      v_desc := trim(coalesce(v_line->>'description', ''));
      if v_desc = '' then continue; end if;
      v_qty := greatest(coalesce((v_line->>'quantity')::numeric, 1), 0.0001);
      v_unit := greatest(coalesce((v_line->>'unit_price')::numeric, 0), 0);
      v_line_total := round(v_qty * v_unit, 2);
      v_sort := v_sort + 1;
      insert into public.invoice_lines (
        firm_id, invoice_id, description, quantity_hours, unit_price, line_total, sort_order
      ) values (
        p_firm_id, v_invoice_id, v_desc, v_qty, v_unit, v_line_total, v_sort
      );
    end loop;
  end if;

  if v_requested > 0 then
    for v_ex in
      select ex.*
      from public.expenses ex
      where ex.id = any(v_expense_ids)
        and ex.firm_id = p_firm_id
        and ex.matter_id = p_matter_id
        and ex.billable
        and ex.status = 'approved'
        and ex.invoice_line_id is null
        and ex.currency = v_currency
      order by ex.expense_date, ex.created_at
      for update
    loop
      v_sort := v_sort + 1;
      insert into public.invoice_lines (
        firm_id, invoice_id, expense_id, description, quantity_hours, unit_price, line_total, sort_order
      ) values (
        p_firm_id, v_invoice_id, v_ex.id,
        coalesce(v_ex.vendor || ': ', '') || v_ex.description,
        1, v_ex.amount, v_ex.amount, v_sort
      ) returning id into v_line_id;
      update public.expenses set invoice_line_id = v_line_id, updated_at = now() where id = v_ex.id;
    end loop;
  end if;

  select coalesce(sum(il.line_total), 0) into v_subtotal
  from public.invoice_lines il
  where il.invoice_id = v_invoice_id;

  if v_subtotal <= 0 then
    delete from public.invoices where id = v_invoice_id;
    raise exception 'invalid_total';
  end if;

  if coalesce(p_vat_included, false) then
    v_tax := round(v_subtotal * 0.12, 2);
  else
    v_tax := 0;
  end if;

  update public.invoices
  set subtotal = v_subtotal, tax_amount = v_tax, total = v_subtotal + v_tax, updated_at = now()
  where id = v_invoice_id;

  perform public.log_audit_event(
    p_firm_id, 'billing_statement.prepared', 'invoice', v_invoice_id,
    jsonb_build_object('source', 'manual', 'expense_count', v_requested)
  );
  return v_invoice_id;
end;
$$;

grant execute on function public.create_draft_invoice_manual(uuid, uuid, char, jsonb, boolean, date, text, uuid[]) to authenticated;