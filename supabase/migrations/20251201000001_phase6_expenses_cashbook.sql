-- CounselOne Phase 6 — M05 Expenses, M06 Cashbook MVP, billing integration

create type public.expense_status as enum ('draft', 'submitted', 'approved', 'rejected');
create type public.cashbook_entry_kind as enum ('receipt', 'disbursement', 'adjustment');

-- ---------------------------------------------------------------------------
-- Expense categories (firm-scoped)
-- ---------------------------------------------------------------------------

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  constraint expense_categories_firm_name unique (firm_id, name)
);

create index expense_categories_firm_idx on public.expense_categories (firm_id);

insert into public.expense_categories (firm_id, name)
select f.id, c.name
from public.firms f
cross join (
  values
    ('Filing fees'),
    ('Court costs'),
    ('Travel'),
    ('Research'),
    ('Other')
) as c(name)
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------------

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  matter_id uuid not null references public.matters (id) on delete cascade,
  category_id uuid references public.expense_categories (id) on delete set null,
  expense_date date not null default current_date,
  vendor text,
  description text not null,
  amount numeric(18, 2) not null check (amount > 0),
  currency char(3) not null,
  billable boolean not null default true,
  status public.expense_status not null default 'draft',
  invoice_line_id uuid,
  paid_on date,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index expenses_firm_matter_idx on public.expenses (firm_id, matter_id);
create index expenses_unbilled_idx on public.expenses (firm_id, matter_id)
  where billable and status = 'approved' and invoice_line_id is null;

-- ---------------------------------------------------------------------------
-- Invoice lines ↔ expenses
-- ---------------------------------------------------------------------------

alter table public.invoice_lines
  add column if not exists expense_id uuid references public.expenses (id) on delete set null;

create unique index if not exists invoice_lines_expense_id_unique
  on public.invoice_lines (expense_id)
  where expense_id is not null;

alter table public.expenses
  add constraint expenses_invoice_line_fkey
  foreign key (invoice_line_id) references public.invoice_lines (id) on delete set null;

-- ---------------------------------------------------------------------------
-- Cashbook
-- ---------------------------------------------------------------------------

create table public.cashbook_categories (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  name text not null,
  kind public.cashbook_entry_kind not null,
  created_at timestamptz not null default now(),
  constraint cashbook_categories_firm_name unique (firm_id, name)
);

insert into public.cashbook_categories (firm_id, name, kind)
select f.id, c.name, c.kind
from public.firms f
cross join (
  values
    ('Client fee receipts', 'receipt'::public.cashbook_entry_kind),
    ('Expense disbursements', 'disbursement'::public.cashbook_entry_kind),
    ('Manual receipt', 'receipt'::public.cashbook_entry_kind),
    ('Manual disbursement', 'disbursement'::public.cashbook_entry_kind),
    ('Adjustment', 'adjustment'::public.cashbook_entry_kind)
) as c(name, kind)
on conflict do nothing;

create table public.cashbook_entries (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  entry_date date not null default current_date,
  kind public.cashbook_entry_kind not null,
  amount numeric(18, 2) not null check (amount > 0),
  currency char(3) not null,
  category_id uuid references public.cashbook_categories (id) on delete set null,
  matter_id uuid references public.matters (id) on delete set null,
  description text not null,
  reference text,
  source_type text,
  source_id uuid,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  constraint cashbook_entries_source_unique unique (firm_id, source_type, source_id)
);

create index cashbook_entries_firm_date_idx on public.cashbook_entries (firm_id, entry_date desc);

-- ---------------------------------------------------------------------------
-- Access helpers
-- ---------------------------------------------------------------------------

create or replace function public.user_can_access_expense(p_firm_id uuid, p_expense_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.expenses e
    where e.id = p_expense_id
      and e.firm_id = p_firm_id
      and public.has_active_firm_membership(p_firm_id)
      and public.has_permission(p_firm_id, 'expense.read')
      and public.user_can_access_matter(p_firm_id, e.matter_id)
  );
$$;

create or replace function public.cashbook_category_for_firm(
  p_firm_id uuid,
  p_name text,
  p_kind public.cashbook_entry_kind
)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.cashbook_categories
  where firm_id = p_firm_id and name = p_name and kind = p_kind
  limit 1;
$$;

create or replace function public.post_cashbook_entry_idempotent(
  p_firm_id uuid,
  p_entry_date date,
  p_kind public.cashbook_entry_kind,
  p_amount numeric,
  p_currency char(3),
  p_description text,
  p_category_name text,
  p_category_kind public.cashbook_entry_kind,
  p_matter_id uuid default null,
  p_reference text default null,
  p_source_type text default null,
  p_source_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cat uuid;
  v_id uuid;
begin
  if p_source_type is not null and p_source_id is not null then
    select id into v_id from public.cashbook_entries
    where firm_id = p_firm_id and source_type = p_source_type and source_id = p_source_id;
    if v_id is not null then return v_id; end if;
  end if;

  v_cat := public.cashbook_category_for_firm(p_firm_id, p_category_name, p_category_kind);

  insert into public.cashbook_entries (
    firm_id, entry_date, kind, amount, currency, category_id, matter_id,
    description, reference, source_type, source_id, created_by
  ) values (
    p_firm_id, coalesce(p_entry_date, current_date), p_kind, p_amount, p_currency, v_cat,
    p_matter_id, p_description, p_reference, p_source_type, p_source_id, auth.uid()
  )
  on conflict (firm_id, source_type, source_id) do nothing
  returning id into v_id;

  if v_id is null and p_source_type is not null and p_source_id is not null then
    select id into v_id from public.cashbook_entries
    where firm_id = p_firm_id and source_type = p_source_type and source_id = p_source_id;
  end if;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

insert into public.permissions (code, resource, action, description) values
  ('expense.read', 'expense', 'read', 'View expenses'),
  ('expense.create', 'expense', 'create', 'Record expenses'),
  ('expense.submit', 'expense', 'submit', 'Submit expenses for approval'),
  ('expense.approve', 'expense', 'approve', 'Approve or reject expenses'),
  ('expense.pay', 'expense', 'pay', 'Mark expenses paid (cashbook)'),
  ('cashbook.read', 'cashbook', 'read', 'View cashbook entries'),
  ('cashbook.create', 'cashbook', 'create', 'Post manual cashbook entries'),
  ('report.read', 'report', 'read', 'View operational and financial reports')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in (
  'expense.read', 'expense.create', 'expense.submit', 'expense.approve', 'expense.pay',
  'cashbook.read', 'cashbook.create', 'report.read'
)
where r.code in ('managing_partner', 'firm_admin', 'accounting_officer')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in ('expense.read', 'expense.create', 'expense.submit', 'report.read')
where r.code in ('lawyer', 'paralegal')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Expense RPCs
-- ---------------------------------------------------------------------------

create or replace function public.create_expense(
  p_firm_id uuid,
  p_matter_id uuid,
  p_description text,
  p_amount numeric,
  p_expense_date date default current_date,
  p_vendor text default null,
  p_category_id uuid default null,
  p_billable boolean default true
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
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if not public.has_permission(p_firm_id, 'expense.create') then raise exception 'missing_expense_create'; end if;
  if not public.user_can_access_matter(p_firm_id, p_matter_id) then raise exception 'matter_access_denied'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount'; end if;
  if nullif(trim(coalesce(p_description, '')), '') is null then raise exception 'missing_description'; end if;

  select default_currency into v_currency from public.firms where id = p_firm_id;
  v_currency := coalesce(v_currency, 'PHP');

  insert into public.expenses (
    firm_id, matter_id, category_id, expense_date, vendor, description,
    amount, currency, billable, status, created_by
  ) values (
    p_firm_id, p_matter_id, p_category_id, coalesce(p_expense_date, current_date),
    nullif(trim(coalesce(p_vendor, '')), ''),
    trim(p_description),
    round(p_amount, 2), v_currency, coalesce(p_billable, true), 'draft', v_user
  ) returning id into v_id;

  perform public.log_audit_event(p_firm_id, 'expense.created', 'expense', v_id, jsonb_build_object('matter_id', p_matter_id));
  return v_id;
end;
$$;

create or replace function public.submit_expense(p_firm_id uuid, p_expense_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_exp public.expenses%rowtype;
begin
  if not public.has_permission(p_firm_id, 'expense.submit') then raise exception 'missing_expense_submit'; end if;
  if not public.user_can_access_expense(p_firm_id, p_expense_id) then raise exception 'expense_access_denied'; end if;

  select * into v_exp from public.expenses where id = p_expense_id and firm_id = p_firm_id for update;
  if v_exp.status <> 'draft' then raise exception 'expense_not_draft'; end if;

  update public.expenses set status = 'submitted', updated_at = now() where id = p_expense_id;
  perform public.log_audit_event(p_firm_id, 'expense.submitted', 'expense', p_expense_id, '{}'::jsonb);
end;
$$;

create or replace function public.review_expense(
  p_firm_id uuid,
  p_expense_id uuid,
  p_approve boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_exp public.expenses%rowtype;
begin
  if not public.has_permission(p_firm_id, 'expense.approve') then raise exception 'missing_expense_approve'; end if;
  if not public.user_can_access_expense(p_firm_id, p_expense_id) then raise exception 'expense_access_denied'; end if;

  select * into v_exp from public.expenses where id = p_expense_id and firm_id = p_firm_id for update;
  if v_exp.status <> 'submitted' then raise exception 'expense_not_submitted'; end if;

  update public.expenses
  set status = case when p_approve then 'approved'::public.expense_status else 'rejected'::public.expense_status end,
      updated_at = now()
  where id = p_expense_id;

  perform public.log_audit_event(
    p_firm_id, case when p_approve then 'expense.approved' else 'expense.rejected' end,
    'expense', p_expense_id, '{}'::jsonb
  );
end;
$$;

create or replace function public.mark_expense_paid(
  p_firm_id uuid,
  p_expense_id uuid,
  p_paid_on date default current_date
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_exp public.expenses%rowtype;
begin
  if not public.has_permission(p_firm_id, 'expense.pay') then raise exception 'missing_expense_pay'; end if;
  if not public.user_can_access_expense(p_firm_id, p_expense_id) then raise exception 'expense_access_denied'; end if;

  select * into v_exp from public.expenses where id = p_expense_id and firm_id = p_firm_id for update;
  if v_exp.status <> 'approved' then raise exception 'expense_not_approved'; end if;
  if v_exp.paid_on is not null then raise exception 'expense_already_paid'; end if;

  update public.expenses set paid_on = coalesce(p_paid_on, current_date), updated_at = now() where id = p_expense_id;

  perform public.post_cashbook_entry_idempotent(
    p_firm_id,
    coalesce(p_paid_on, current_date),
    'disbursement'::public.cashbook_entry_kind,
    v_exp.amount,
    v_exp.currency,
  coalesce(v_exp.vendor, 'Expense') || ' — ' || left(v_exp.description, 120),
    'Expense disbursements',
    'disbursement'::public.cashbook_entry_kind,
    v_exp.matter_id,
    null,
    'expense',
    p_expense_id
  );

  perform public.log_audit_event(p_firm_id, 'expense.paid', 'expense', p_expense_id, '{}'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Draft invoice: time + approved billable expenses
-- ---------------------------------------------------------------------------

create or replace function public.create_draft_invoice_from_unbilled(
  p_firm_id uuid,
  p_matter_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_invoice_id uuid;
  v_currency char(3);
  v_client_contact_id uuid;
  v_subtotal numeric(18, 2) := 0;
  v_te record;
  v_ex record;
  v_line_id uuid;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if not public.has_permission(p_firm_id, 'billing.create') then raise exception 'missing_billing_create'; end if;
  if not public.user_can_access_matter(p_firm_id, p_matter_id) then raise exception 'matter_access_denied'; end if;

  select m.client_contact_id, f.default_currency
  into v_client_contact_id, v_currency
  from public.matters m
  join public.firms f on f.id = m.firm_id
  where m.id = p_matter_id and m.firm_id = p_firm_id;

  insert into public.invoices (firm_id, matter_id, client_contact_id, status, currency, created_by)
  values (p_firm_id, p_matter_id, v_client_contact_id, 'draft', coalesce(v_currency, 'PHP'), v_user)
  returning id into v_invoice_id;

  for v_te in
    select te.*
    from public.time_entries te
    where te.firm_id = p_firm_id
      and te.matter_id = p_matter_id
      and te.billable
      and te.invoice_line_id is null
    for update
  loop
    insert into public.invoice_lines (
      firm_id, invoice_id, time_entry_id, description, quantity_hours, unit_price, line_total
    ) values (
      p_firm_id, v_invoice_id, v_te.id,
      coalesce(v_te.description, v_te.activity, 'Professional services'),
      round(v_te.duration_minutes::numeric / 60, 4), v_te.rate_per_hour, v_te.amount
    ) returning id into v_line_id;
    update public.time_entries set invoice_line_id = v_line_id, updated_at = now() where id = v_te.id;
    v_subtotal := v_subtotal + v_te.amount;
  end loop;

  for v_ex in
    select ex.*
    from public.expenses ex
    where ex.firm_id = p_firm_id
      and ex.matter_id = p_matter_id
      and ex.billable
      and ex.status = 'approved'
      and ex.invoice_line_id is null
    for update
  loop
    insert into public.invoice_lines (
      firm_id, invoice_id, expense_id, description, quantity_hours, unit_price, line_total
    ) values (
      p_firm_id, v_invoice_id, v_ex.id,
      coalesce(v_ex.vendor || ': ', '') || v_ex.description,
      1, v_ex.amount, v_ex.amount
    ) returning id into v_line_id;
    update public.expenses set invoice_line_id = v_line_id, updated_at = now() where id = v_ex.id;
    v_subtotal := v_subtotal + v_ex.amount;
  end loop;

  if v_subtotal = 0 then
    delete from public.invoices where id = v_invoice_id;
    raise exception 'no_eligible_unbilled_items';
  end if;

  update public.invoices
  set subtotal = v_subtotal, total = v_subtotal, updated_at = now()
  where id = v_invoice_id;

  perform public.log_audit_event(p_firm_id, 'invoice.draft_created', 'invoice', v_invoice_id, '{"source":"unbilled"}'::jsonb);
  return v_invoice_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Cashbook manual entry + payment hook
-- ---------------------------------------------------------------------------

create or replace function public.create_cashbook_entry(
  p_firm_id uuid,
  p_kind public.cashbook_entry_kind,
  p_amount numeric,
  p_description text,
  p_entry_date date default current_date,
  p_matter_id uuid default null,
  p_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_currency char(3);
  v_cat_name text;
  v_id uuid;
begin
  if not public.has_permission(p_firm_id, 'cashbook.create') then raise exception 'missing_cashbook_create'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount'; end if;
  if nullif(trim(p_description), '') is null then raise exception 'missing_description'; end if;
  if p_matter_id is not null and not public.user_can_access_matter(p_firm_id, p_matter_id) then
    raise exception 'matter_access_denied';
  end if;

  select default_currency into v_currency from public.firms where id = p_firm_id;
  v_currency := coalesce(v_currency, 'PHP');

  v_cat_name := case p_kind
    when 'receipt' then 'Manual receipt'
    when 'disbursement' then 'Manual disbursement'
    else 'Adjustment'
  end;

  insert into public.cashbook_entries (
    firm_id, entry_date, kind, amount, currency, category_id, matter_id,
    description, reference, created_by
  ) values (
    p_firm_id, coalesce(p_entry_date, current_date), p_kind, round(p_amount, 2), v_currency,
    public.cashbook_category_for_firm(p_firm_id, v_cat_name, p_kind),
    p_matter_id, trim(p_description), p_reference, auth.uid()
  ) returning id into v_id;

  perform public.log_audit_event(p_firm_id, 'cashbook.manual_entry', 'cashbook_entry', v_id, jsonb_build_object('kind', p_kind));
  return v_id;
end;
$$;

create or replace function public.record_invoice_payment(
  p_firm_id uuid,
  p_invoice_id uuid,
  p_amount numeric,
  p_method text default 'manual',
  p_reference text default null,
  p_paid_on date default current_date
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_outstanding numeric(18, 2);
  v_payment_id uuid;
  v_new_paid numeric(18, 2);
  v_status public.invoice_status;
begin
  if not public.has_permission(p_firm_id, 'billing.record_payment') then raise exception 'missing_record_payment'; end if;
  if not public.user_can_access_invoice(p_firm_id, p_invoice_id) then raise exception 'invoice_access_denied'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount'; end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id for update;
  if v_inv.status not in ('issued', 'partially_paid') then raise exception 'invoice_not_payable'; end if;

  v_outstanding := v_inv.total - v_inv.amount_paid;
  if p_amount > v_outstanding then raise exception 'payment_exceeds_outstanding'; end if;

  insert into public.payments (firm_id, amount, currency, paid_on, method, reference, created_by)
  values (p_firm_id, p_amount, v_inv.currency, coalesce(p_paid_on, current_date), coalesce(p_method, 'manual'), p_reference, auth.uid())
  returning id into v_payment_id;

  insert into public.payment_allocations (firm_id, payment_id, invoice_id, amount)
  values (p_firm_id, v_payment_id, p_invoice_id, p_amount);

  v_new_paid := v_inv.amount_paid + p_amount;
  v_status := case when v_new_paid >= v_inv.total then 'paid'::public.invoice_status else 'partially_paid'::public.invoice_status end;

  update public.invoices
  set amount_paid = v_new_paid, status = v_status, updated_at = now()
  where id = p_invoice_id;

  perform public.post_cashbook_entry_idempotent(
    p_firm_id,
    coalesce(p_paid_on, current_date),
    'receipt'::public.cashbook_entry_kind,
    p_amount,
    v_inv.currency,
    'Invoice payment ' || coalesce(v_inv.invoice_number, p_invoice_id::text),
    'Client fee receipts',
    'receipt'::public.cashbook_entry_kind,
    v_inv.matter_id,
    p_reference,
    'payment',
    v_payment_id
  );

  perform public.log_audit_event(p_firm_id, 'payment.recorded', 'invoice', p_invoice_id, jsonb_build_object('amount', p_amount));
  return v_payment_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.expense_categories enable row level security;
alter table public.expenses enable row level security;
alter table public.cashbook_categories enable row level security;
alter table public.cashbook_entries enable row level security;

create policy expense_categories_select on public.expense_categories for select to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'expense.read'));

create policy expenses_select on public.expenses for select to authenticated
  using (public.user_can_access_expense(firm_id, id));

create policy cashbook_categories_select on public.cashbook_categories for select to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'cashbook.read'));

create policy cashbook_entries_select on public.cashbook_entries for select to authenticated
  using (
    public.has_active_firm_membership(firm_id)
    and public.has_permission(firm_id, 'cashbook.read')
    and (matter_id is null or public.user_can_access_matter(firm_id, matter_id))
  );

create trigger expenses_set_updated_at before update on public.expenses
for each row execute function public.set_updated_at();

grant select on public.expense_categories to authenticated;
grant select on public.expenses to authenticated;
grant select on public.cashbook_categories to authenticated;
grant select on public.cashbook_entries to authenticated;

grant execute on function public.user_can_access_expense(uuid, uuid) to authenticated;
grant execute on function public.create_expense(uuid, uuid, text, numeric, date, text, uuid, boolean) to authenticated;
grant execute on function public.submit_expense(uuid, uuid) to authenticated;
grant execute on function public.review_expense(uuid, uuid, boolean) to authenticated;
grant execute on function public.mark_expense_paid(uuid, uuid, date) to authenticated;
grant execute on function public.create_draft_invoice_from_unbilled(uuid, uuid) to authenticated;
grant execute on function public.create_cashbook_entry(uuid, public.cashbook_entry_kind, numeric, text, date, uuid, text) to authenticated;