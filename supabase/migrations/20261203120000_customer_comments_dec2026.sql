-- Customer comments (3 Dec 2026 PPTX): matter create RLS, multi-recipient invoice email,
-- per-client billing currency, retainer monthly rollover periods.

-- ---------------------------------------------------------------------------
-- Per-client / per-matter billing currency
-- ---------------------------------------------------------------------------
alter table public.contacts
  add column if not exists billing_currency char(3);

alter table public.matters
  add column if not exists billing_currency char(3);

-- ---------------------------------------------------------------------------
-- Matter create: allow party + member inserts during creation (was blocking save)
-- ---------------------------------------------------------------------------
drop policy if exists matter_parties_write on public.matter_parties;
drop policy if exists matter_parties_select on public.matter_parties;

create policy matter_parties_select on public.matter_parties for select to authenticated
  using (public.user_can_access_matter(firm_id, matter_id));

create policy matter_parties_insert on public.matter_parties for insert to authenticated
  with check (
    public.has_active_firm_membership(firm_id)
    and (
      public.has_permission(firm_id, 'matter.edit')
      or public.has_permission(firm_id, 'matter.create')
    )
    and exists (select 1 from public.matters m where m.id = matter_id and m.firm_id = firm_id)
  );

create policy matter_parties_update on public.matter_parties for update to authenticated
  using (public.user_can_access_matter(firm_id, matter_id) and public.has_permission(firm_id, 'matter.edit'));

create policy matter_parties_delete on public.matter_parties for delete to authenticated
  using (public.user_can_access_matter(firm_id, matter_id) and public.has_permission(firm_id, 'matter.edit'));

drop policy if exists matter_members_write on public.matter_members;

create policy matter_members_insert on public.matter_members for insert to authenticated
  with check (
    public.has_active_firm_membership(firm_id)
    and (
      public.has_permission(firm_id, 'matter.manage')
      or public.has_permission(firm_id, 'matter.create')
    )
    and exists (select 1 from public.matters m where m.id = matter_id and m.firm_id = firm_id)
  );

create policy matter_members_update on public.matter_members for update to authenticated
  using (public.has_permission(firm_id, 'matter.manage'));

create policy matter_members_delete on public.matter_members for delete to authenticated
  using (public.has_permission(firm_id, 'matter.manage'));

-- Solo / firm owners: ensure billing + matter permissions on trial provision path
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.code = 'lawyer'
  and p.code in ('billing.create', 'billing.issue', 'billing.read', 'time.create', 'time.read')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Invoice email recipients (matter parties + billing client)
-- ---------------------------------------------------------------------------
create or replace function public.list_invoice_email_recipients(p_firm_id uuid, p_invoice_id uuid)
returns table (
  contact_id uuid,
  display_name text,
  email text,
  is_primary boolean,
  party_role text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
begin
  if not public.has_permission(p_firm_id, 'billing.issue') then
    raise exception 'missing_permission';
  end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id;
  if not found then
    raise exception 'invoice_not_found';
  end if;

  return query
  with primary_client as (
    select
      c.id as contact_id,
      c.display_name,
      c.email,
      true as is_primary,
      'client'::text as party_role
    from public.contacts c
    where c.id = v_inv.client_contact_id and c.firm_id = p_firm_id and c.email is not null
  ),
  matter_contacts as (
    select distinct on (c.id)
      c.id as contact_id,
      c.display_name,
      c.email,
      false as is_primary,
      mp.party_role::text
    from public.matter_parties mp
    join public.contacts c on c.id = mp.contact_id and c.firm_id = p_firm_id
    where mp.matter_id = v_inv.matter_id
      and mp.firm_id = p_firm_id
      and c.email is not null
      and c.archived_at is null
    order by c.id, mp.party_role
  )
  select * from primary_client
  union all
  select m.* from matter_contacts m
  where not exists (select 1 from primary_client p where p.contact_id = m.contact_id);
end;
$$;

grant execute on function public.list_invoice_email_recipients(uuid, uuid) to authenticated;

create or replace function public.firm_notify_client_invoice_issued(
  p_firm_id uuid,
  p_invoice_id uuid,
  p_recipient_contact_ids uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_settings public.firm_billing_notification_settings%rowtype;
  v_firm_name text;
  v_vars jsonb;
  v_subj text;
  v_body text;
  v_key text;
  v_email_id uuid;
  v_rec record;
  v_queued int := 0;
  v_skipped int := 0;
  v_use_ids uuid[];
begin
  if not public.has_permission(p_firm_id, 'billing.issue') then
    raise exception 'missing_permission';
  end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id;
  if not found then
    raise exception 'invoice_not_found';
  end if;

  select * into v_settings from public.firm_billing_notification_settings where firm_id = p_firm_id;
  if found and not coalesce(v_settings.auto_notify_on_issue, true) then
    return jsonb_build_object('skipped', true, 'reason', 'auto_notify_disabled');
  end if;

  select name into v_firm_name from public.firms where id = p_firm_id;

  v_key := format('client_issued:%s', p_invoice_id);

  perform public.queue_notification_delivery(
    p_firm_id,
    'client_invoice_issued',
    'in_app',
    null,
    format('Invoice issued — %s', coalesce(v_inv.invoice_number, 'Invoice')),
    format(
      'Invoice %s issued. Total %s %s, due %s.',
      coalesce(v_inv.invoice_number, v_inv.id::text),
      v_inv.currency,
      to_char(v_inv.total, 'FM999,999,990.00'),
      coalesce(v_inv.due_date::text, '—')
    ),
    'invoice',
    p_invoice_id,
    v_key || ':in_app',
    jsonb_build_object('invoice_number', v_inv.invoice_number, 'total', v_inv.total)
  );

  if p_recipient_contact_ids is not null and cardinality(p_recipient_contact_ids) > 0 then
    v_use_ids := p_recipient_contact_ids;
  else
    select array_agg(r.contact_id) into v_use_ids
    from public.list_invoice_email_recipients(p_firm_id, p_invoice_id) r;
  end if;

  if v_use_ids is null or cardinality(v_use_ids) = 0 then
    return jsonb_build_object('skipped_email', true, 'reason', 'no_recipients');
  end if;

  for v_rec in
    select c.id, c.email, c.display_name
    from public.contacts c
    where c.firm_id = p_firm_id and c.id = any (v_use_ids) and c.email is not null
  loop
    v_vars := jsonb_build_object(
      'client_name', coalesce(v_rec.display_name, 'Client'),
      'invoice_number', coalesce(v_inv.invoice_number, ''),
      'firm_name', coalesce(v_firm_name, 'Firm'),
      'currency', v_inv.currency,
      'total', to_char(v_inv.total, 'FM999,999,990.00'),
      'due_date', coalesce(v_inv.due_date::text, '')
    );

    select t.subject, t.body into v_subj, v_body
    from public.resolve_email_template('client_invoice_issued', p_firm_id, v_vars) t;

    v_subj := coalesce(v_subj, format('Invoice %s from %s', coalesce(v_inv.invoice_number, ''), coalesce(v_firm_name, '')));
    v_body := coalesce(v_body, format(
      E'Dear %s,\n\nPlease find your invoice %s for %s %s, due %s.\n\n%s',
      coalesce(v_rec.display_name, 'Client'),
      coalesce(v_inv.invoice_number, ''),
      v_inv.currency,
      to_char(v_inv.total, 'FM999,999,990.00'),
      coalesce(v_inv.due_date::text, '—'),
      coalesce(v_firm_name, '')
    ));

    select public.queue_notification_delivery(
      p_firm_id,
      'client_invoice_issued',
      'email',
      v_rec.email,
      v_subj,
      v_body,
      'invoice',
      p_invoice_id,
      v_key || ':email:' || v_rec.id::text,
      jsonb_build_object('to', v_rec.email, 'contact_id', v_rec.id, 'invoice_id', p_invoice_id)
    ) into v_email_id;

    if v_email_id is not null then
      v_queued := v_queued + 1;
    else
      v_skipped := v_skipped + 1;
    end if;
  end loop;

  return jsonb_build_object('queued_email_count', v_queued, 'skipped', v_skipped);
end;
$$;

create or replace function public.issue_invoice(
  p_firm_id uuid,
  p_invoice_id uuid,
  p_due_date date default null,
  p_notify_client boolean default true,
  p_recipient_contact_ids uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_num text;
  v_notify jsonb := '{}'::jsonb;
begin
  if not public.has_permission(p_firm_id, 'billing.issue') then raise exception 'missing_billing_issue'; end if;
  if not public.user_can_access_invoice(p_firm_id, p_invoice_id) then raise exception 'invoice_access_denied'; end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id for update;
  if v_inv.status <> 'draft' then raise exception 'invoice_not_draft'; end if;

  v_num := public.next_invoice_number(p_firm_id);

  update public.invoices
  set status = 'issued',
      invoice_number = v_num,
      issue_date = current_date,
      due_date = coalesce(p_due_date, current_date + 30),
      updated_at = now()
  where id = p_invoice_id;

  perform public.log_audit_event(p_firm_id, 'invoice.issued', 'invoice', p_invoice_id, jsonb_build_object('invoice_number', v_num));

  if coalesce(p_notify_client, true) then
    v_notify := public.firm_notify_client_invoice_issued(p_firm_id, p_invoice_id, p_recipient_contact_ids);
  end if;

  return jsonb_build_object('invoice_number', v_num, 'notification', v_notify);
end;
$$;

create or replace function public.firm_resend_client_invoice_notification(
  p_firm_id uuid,
  p_invoice_id uuid,
  p_recipient_contact_ids uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
begin
  if not public.has_permission(p_firm_id, 'billing.issue') then
    raise exception 'missing_permission';
  end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id;
  if not found or v_inv.status = 'draft' then
    raise exception 'invoice_not_issued';
  end if;

  return public.firm_notify_client_invoice_issued(p_firm_id, p_invoice_id, p_recipient_contact_ids);
end;
$$;

grant execute on function public.firm_notify_client_invoice_issued(uuid, uuid, uuid[]) to authenticated;
grant execute on function public.issue_invoice(uuid, uuid, date, boolean, uuid[]) to authenticated;
grant execute on function public.firm_resend_client_invoice_notification(uuid, uuid, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Retainer monthly periods (rollover months engine)
-- ---------------------------------------------------------------------------
create table if not exists public.retainer_period_balances (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  retainer_agreement_id uuid not null references public.retainer_agreements (id) on delete cascade,
  period_month date not null,
  included_hours numeric not null default 0,
  rollover_in_hours numeric not null default 0,
  hours_used numeric not null default 0,
  rollover_out_hours numeric not null default 0,
  expiring_rollover_hours numeric not null default 0,
  created_at timestamptz not null default now(),
  unique (retainer_agreement_id, period_month)
);

create index if not exists retainer_period_balances_firm_idx
  on public.retainer_period_balances (firm_id, period_month desc);

alter table public.retainer_period_balances enable row level security;

create policy retainer_period_balances_select on public.retainer_period_balances for select to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'retainer.read'));

grant select on public.retainer_period_balances to authenticated;
grant all on public.retainer_period_balances to service_role;

create or replace function public.advance_retainer_periods(p_as_of date default current_date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ret record;
  v_month date := date_trunc('month', p_as_of)::date;
  v_prev date := (v_month - interval '1 month')::date;
  v_prev_row public.retainer_period_balances%rowtype;
  v_unused numeric;
  v_out numeric;
  v_expiring numeric;
  v_processed int := 0;
begin
  for v_ret in
    select * from public.retainer_agreements where status = 'active' and (end_date is null or end_date >= v_month)
  loop
    if not exists (
      select 1 from public.retainer_period_balances b
      where b.retainer_agreement_id = v_ret.id and b.period_month = v_month
    ) then
      v_out := 0;
      v_expiring := 0;
      if v_ret.rollover_months > 0 then
        select * into v_prev_row from public.retainer_period_balances b
        where b.retainer_agreement_id = v_ret.id and b.period_month = v_prev;
        if found then
          v_unused := greatest(0, v_prev_row.included_hours + v_prev_row.rollover_in_hours - v_prev_row.hours_used);
          v_out := v_unused;
          select coalesce(sum(b.rollover_in_hours + b.included_hours - b.hours_used), 0)
            into v_expiring
          from public.retainer_period_balances b
          where b.retainer_agreement_id = v_ret.id
            and b.period_month < v_month
            and b.period_month < (v_month - make_interval(months => v_ret.rollover_months))::date;
          v_expiring := greatest(v_expiring, 0);
        end if;
      end if;

      insert into public.retainer_period_balances (
        firm_id, retainer_agreement_id, period_month, included_hours, rollover_in_hours, expiring_rollover_hours
      ) values (
        v_ret.firm_id, v_ret.id, v_month, v_ret.included_hours, v_out, v_expiring
      );

      update public.retainer_agreements
      set rollover_hours = v_out, updated_at = now()
      where id = v_ret.id;

      v_processed := v_processed + 1;
    end if;
  end loop;

  return jsonb_build_object('as_of', p_as_of, 'period_month', v_month, 'retainers_advanced', v_processed);
end;
$$;

grant execute on function public.advance_retainer_periods(date) to service_role;

create or replace function public.get_retainer_period_summary(p_firm_id uuid, p_retainer_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_month date := date_trunc('month', current_date)::date;
  v_row public.retainer_period_balances%rowtype;
  v_ret public.retainer_agreements%rowtype;
begin
  if not public.has_permission(p_firm_id, 'retainer.read') then
    raise exception 'missing_permission';
  end if;
  select * into v_ret from public.retainer_agreements where id = p_retainer_id and firm_id = p_firm_id;
  if not found then
    raise exception 'not_found';
  end if;

  perform public.advance_retainer_periods(current_date);

  select * into v_row from public.retainer_period_balances
  where retainer_agreement_id = p_retainer_id and period_month = v_month;

  return jsonb_build_object(
    'retainer_id', p_retainer_id,
    'period_month', v_month,
    'included_hours', coalesce(v_row.included_hours, v_ret.included_hours),
    'rollover_in_hours', coalesce(v_row.rollover_in_hours, v_ret.rollover_hours),
    'hours_used', coalesce(v_row.hours_used, v_ret.hours_used),
    'rollover_out_hours', coalesce(v_row.rollover_out_hours, 0),
    'expiring_rollover_hours', coalesce(v_row.expiring_rollover_hours, 0),
    'rollover_months', v_ret.rollover_months
  );
end;
$$;

grant execute on function public.get_retainer_period_summary(uuid, uuid) to authenticated;