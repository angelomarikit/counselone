-- CounselOne Phase 7 — M07 Client funds / trust + retainers (MVP)

create type public.fund_ledger_entry_type as enum ('deposit', 'refund', 'disbursement', 'invoice_application');
create type public.retainer_status as enum ('active', 'expired', 'closed');

-- ---------------------------------------------------------------------------
-- Trust accounts (firm-level)
-- ---------------------------------------------------------------------------

create table public.trust_accounts (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  name text not null,
  currency char(3) not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  constraint trust_accounts_firm_name unique (firm_id, name)
);

create index trust_accounts_firm_idx on public.trust_accounts (firm_id);

insert into public.trust_accounts (firm_id, name, currency, is_default)
select f.id, 'Primary trust account', coalesce(f.default_currency, 'PHP'), true
from public.firms f
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Client fund accounts
-- ---------------------------------------------------------------------------

create table public.client_fund_accounts (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  trust_account_id uuid not null references public.trust_accounts (id) on delete restrict,
  matter_id uuid not null references public.matters (id) on delete cascade,
  client_contact_id uuid references public.contacts (id) on delete set null,
  label text not null default 'Client trust',
  currency char(3) not null,
  balance numeric(18, 2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint client_fund_accounts_firm_matter_trust unique (firm_id, matter_id, trust_account_id)
);

create index client_fund_accounts_firm_idx on public.client_fund_accounts (firm_id);

-- ---------------------------------------------------------------------------
-- Fund ledger (append-only)
-- ---------------------------------------------------------------------------

create table public.fund_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  client_fund_account_id uuid not null references public.client_fund_accounts (id) on delete cascade,
  entry_type public.fund_ledger_entry_type not null,
  amount numeric(18, 2) not null check (amount > 0),
  entry_date date not null default current_date,
  description text not null,
  reference text,
  invoice_id uuid references public.invoices (id) on delete set null,
  idempotency_key text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  constraint fund_ledger_idempotency unique (firm_id, idempotency_key)
);

create index fund_ledger_account_idx on public.fund_ledger_entries (client_fund_account_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Retainers
-- ---------------------------------------------------------------------------

create table public.retainer_agreements (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  matter_id uuid not null references public.matters (id) on delete cascade,
  title text not null,
  currency char(3) not null,
  fee_amount numeric(18, 2),
  included_hours numeric(18, 4) not null check (included_hours > 0),
  hours_used numeric(18, 4) not null default 0,
  rollover_hours numeric(18, 4) not null default 0,
  start_date date not null default current_date,
  end_date date,
  status public.retainer_status not null default 'active',
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index retainer_agreements_firm_matter_idx on public.retainer_agreements (firm_id, matter_id);

create table public.retainer_usage (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  retainer_agreement_id uuid not null references public.retainer_agreements (id) on delete cascade,
  time_entry_id uuid not null references public.time_entries (id) on delete cascade,
  hours numeric(18, 4) not null check (hours > 0),
  created_at timestamptz not null default now(),
  constraint retainer_usage_time_entry_unique unique (time_entry_id)
);

-- ---------------------------------------------------------------------------
-- Access helpers
-- ---------------------------------------------------------------------------

create or replace function public.user_can_access_client_fund_account(p_firm_id uuid, p_account_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.client_fund_accounts a
    where a.id = p_account_id
      and a.firm_id = p_firm_id
      and public.has_active_firm_membership(p_firm_id)
      and public.has_permission(p_firm_id, 'trust.read')
      and public.user_can_access_matter(p_firm_id, a.matter_id)
  );
$$;

create or replace function public.user_can_access_retainer(p_firm_id uuid, p_retainer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.retainer_agreements r
    where r.id = p_retainer_id
      and r.firm_id = p_firm_id
      and public.has_active_firm_membership(p_firm_id)
      and public.has_permission(p_firm_id, 'retainer.read')
      and public.user_can_access_matter(p_firm_id, r.matter_id)
  );
$$;

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

insert into public.permissions (code, resource, action, description) values
  ('trust.read', 'trust', 'read', 'View client fund accounts and ledger'),
  ('trust.manage', 'trust', 'manage', 'Open client fund accounts'),
  ('trust.deposit', 'trust', 'deposit', 'Record trust deposits'),
  ('trust.disburse', 'trust', 'disburse', 'Disbursements and refunds from trust'),
  ('trust.apply_invoice', 'trust', 'apply_invoice', 'Apply trust funds to invoices'),
  ('retainer.read', 'retainer', 'read', 'View retainer agreements'),
  ('retainer.create', 'retainer', 'create', 'Create retainer agreements'),
  ('retainer.manage', 'retainer', 'manage', 'Allocate time to retainers')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in (
  'trust.read', 'trust.manage', 'trust.deposit', 'trust.disburse', 'trust.apply_invoice',
  'retainer.read', 'retainer.create', 'retainer.manage'
)
where r.code in ('managing_partner', 'firm_admin', 'accounting_officer')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in ('trust.read', 'retainer.read')
where r.code in ('lawyer', 'paralegal')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- RPCs — Client funds
-- ---------------------------------------------------------------------------

create or replace function public.create_client_fund_account(
  p_firm_id uuid,
  p_matter_id uuid,
  p_trust_account_id uuid default null,
  p_label text default 'Client trust'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trust uuid := p_trust_account_id;
  v_currency char(3);
  v_client uuid;
  v_id uuid;
begin
  if not public.has_permission(p_firm_id, 'trust.manage') then raise exception 'missing_trust_manage'; end if;
  if not public.user_can_access_matter(p_firm_id, p_matter_id) then raise exception 'matter_access_denied'; end if;

  if v_trust is null then
    select id into v_trust from public.trust_accounts where firm_id = p_firm_id and is_default limit 1;
  end if;
  if v_trust is null then raise exception 'no_trust_account'; end if;

  select m.client_contact_id, coalesce(t.currency, f.default_currency, 'PHP')
  into v_client, v_currency
  from public.matters m
  join public.firms f on f.id = m.firm_id
  join public.trust_accounts t on t.id = v_trust
  where m.id = p_matter_id and m.firm_id = p_firm_id;

  insert into public.client_fund_accounts (
    firm_id, trust_account_id, matter_id, client_contact_id, label, currency
  ) values (
    p_firm_id, v_trust, p_matter_id, v_client, coalesce(nullif(trim(p_label), ''), 'Client trust'), v_currency
  )
  on conflict (firm_id, matter_id, trust_account_id) do update set label = excluded.label
  returning id into v_id;

  perform public.log_audit_event(p_firm_id, 'client_fund_account.upsert', 'client_fund_account', v_id, '{}'::jsonb);
  return v_id;
end;
$$;

create or replace function public.post_client_fund_entry(
  p_firm_id uuid,
  p_account_id uuid,
  p_entry_type public.fund_ledger_entry_type,
  p_amount numeric,
  p_description text,
  p_entry_date date default current_date,
  p_reference text default null,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_acct public.client_fund_accounts%rowtype;
  v_id uuid;
  v_delta numeric(18, 2);
begin
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount'; end if;
  if nullif(trim(p_description), '') is null then raise exception 'missing_description'; end if;

  if p_entry_type = 'deposit' then
    if not public.has_permission(p_firm_id, 'trust.deposit') then
      raise exception 'missing_trust_deposit';
    end if;
  elsif p_entry_type in ('refund', 'disbursement') then
    if not public.has_permission(p_firm_id, 'trust.disburse') then
      raise exception 'missing_trust_disburse';
    end if;
  else
    raise exception 'invalid_entry_type';
  end if;

  if not public.user_can_access_client_fund_account(p_firm_id, p_account_id) then
    raise exception 'account_access_denied';
  end if;

  select * into v_acct from public.client_fund_accounts where id = p_account_id and firm_id = p_firm_id for update;

  if p_entry_type = 'deposit' then
    v_delta := p_amount;
  else
    v_delta := -p_amount;
    if v_acct.balance + v_delta < 0 then raise exception 'insufficient_trust_balance'; end if;
  end if;

  insert into public.fund_ledger_entries (
    firm_id, client_fund_account_id, entry_type, amount, entry_date, description, reference, idempotency_key, created_by
  ) values (
    p_firm_id, p_account_id, p_entry_type, round(p_amount, 2), coalesce(p_entry_date, current_date),
    trim(p_description), p_reference, p_idempotency_key, auth.uid()
  )
  on conflict (firm_id, idempotency_key) do nothing
  returning id into v_id;

  if v_id is null and p_idempotency_key is not null then
    select id into v_id from public.fund_ledger_entries where firm_id = p_firm_id and idempotency_key = p_idempotency_key;
    return v_id;
  end if;

  update public.client_fund_accounts
  set balance = balance + v_delta, updated_at = now()
  where id = p_account_id;

  perform public.log_audit_event(p_firm_id, 'fund_ledger.posted', 'client_fund_account', p_account_id,
    jsonb_build_object('type', p_entry_type, 'amount', p_amount));
  return v_id;
end;
$$;

create or replace function public.apply_client_fund_to_invoice(
  p_firm_id uuid,
  p_account_id uuid,
  p_invoice_id uuid,
  p_amount numeric,
  p_reference text default null,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_acct public.client_fund_accounts%rowtype;
  v_inv public.invoices%rowtype;
  v_outstanding numeric(18, 2);
  v_new_paid numeric(18, 2);
  v_status public.invoice_status;
  v_id uuid;
begin
  if not public.has_permission(p_firm_id, 'trust.apply_invoice') then raise exception 'missing_trust_apply'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount'; end if;
  if not public.user_can_access_client_fund_account(p_firm_id, p_account_id) then raise exception 'account_access_denied'; end if;
  if not public.user_can_access_invoice(p_firm_id, p_invoice_id) then raise exception 'invoice_access_denied'; end if;

  select * into v_acct from public.client_fund_accounts where id = p_account_id and firm_id = p_firm_id for update;
  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id for update;

  if v_inv.matter_id <> v_acct.matter_id then raise exception 'matter_mismatch'; end if;
  if v_inv.currency <> v_acct.currency then raise exception 'currency_mismatch'; end if;
  if v_inv.status not in ('issued', 'partially_paid') then raise exception 'invoice_not_payable'; end if;

  v_outstanding := v_inv.total - v_inv.amount_paid;
  if p_amount > v_outstanding then raise exception 'amount_exceeds_outstanding'; end if;
  if v_acct.balance < p_amount then raise exception 'insufficient_trust_balance'; end if;

  insert into public.fund_ledger_entries (
    firm_id, client_fund_account_id, entry_type, amount, entry_date, description, reference, invoice_id, idempotency_key, created_by
  ) values (
    p_firm_id, p_account_id, 'invoice_application', round(p_amount, 2), current_date,
    'Applied to invoice ' || coalesce(v_inv.invoice_number, p_invoice_id::text),
    p_reference, p_invoice_id, p_idempotency_key, auth.uid()
  )
  on conflict (firm_id, idempotency_key) do nothing
  returning id into v_id;

  if v_id is null and p_idempotency_key is not null then
    select id into v_id from public.fund_ledger_entries where firm_id = p_firm_id and idempotency_key = p_idempotency_key;
    return v_id;
  end if;

  update public.client_fund_accounts set balance = balance - p_amount, updated_at = now() where id = p_account_id;

  v_new_paid := v_inv.amount_paid + p_amount;
  v_status := case when v_new_paid >= v_inv.total then 'paid'::public.invoice_status else 'partially_paid'::public.invoice_status end;
  update public.invoices set amount_paid = v_new_paid, status = v_status, updated_at = now() where id = p_invoice_id;

  perform public.log_audit_event(p_firm_id, 'trust.applied_to_invoice', 'invoice', p_invoice_id, jsonb_build_object('amount', p_amount));
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPCs — Retainers
-- ---------------------------------------------------------------------------

create or replace function public.create_retainer_agreement(
  p_firm_id uuid,
  p_matter_id uuid,
  p_title text,
  p_included_hours numeric,
  p_fee_amount numeric default null,
  p_start_date date default current_date,
  p_end_date date default null,
  p_rollover_hours numeric default 0
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_currency char(3);
  v_id uuid;
begin
  if not public.has_permission(p_firm_id, 'retainer.create') then raise exception 'missing_retainer_create'; end if;
  if not public.user_can_access_matter(p_firm_id, p_matter_id) then raise exception 'matter_access_denied'; end if;
  if p_included_hours is null or p_included_hours <= 0 then raise exception 'invalid_hours'; end if;

  select default_currency into v_currency from public.firms where id = p_firm_id;

  insert into public.retainer_agreements (
    firm_id, matter_id, title, currency, fee_amount, included_hours, rollover_hours, start_date, end_date, created_by
  ) values (
    p_firm_id, p_matter_id, trim(p_title), coalesce(v_currency, 'PHP'), p_fee_amount, p_included_hours,
    coalesce(p_rollover_hours, 0), coalesce(p_start_date, current_date), p_end_date, auth.uid()
  ) returning id into v_id;

  perform public.log_audit_event(p_firm_id, 'retainer.created', 'retainer_agreement', v_id, '{}'::jsonb);
  return v_id;
end;
$$;

create or replace function public.allocate_time_to_retainer(
  p_firm_id uuid,
  p_retainer_id uuid,
  p_time_entry_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ret public.retainer_agreements%rowtype;
  v_te public.time_entries%rowtype;
  v_hours numeric(18, 4);
  v_allowance numeric(18, 4);
begin
  if not public.has_permission(p_firm_id, 'retainer.manage') then raise exception 'missing_retainer_manage'; end if;
  if not public.user_can_access_retainer(p_firm_id, p_retainer_id) then raise exception 'retainer_access_denied'; end if;

  select * into v_ret from public.retainer_agreements where id = p_retainer_id and firm_id = p_firm_id for update;
  if v_ret.status <> 'active' then raise exception 'retainer_not_active'; end if;

  select * into v_te from public.time_entries where id = p_time_entry_id and firm_id = p_firm_id;
  if v_te.matter_id <> v_ret.matter_id then raise exception 'matter_mismatch'; end if;
  if exists (select 1 from public.retainer_usage where time_entry_id = p_time_entry_id) then
    raise exception 'time_already_allocated';
  end if;

  v_hours := round(v_te.duration_minutes::numeric / 60, 4);
  v_allowance := v_ret.included_hours + v_ret.rollover_hours - v_ret.hours_used;
  if v_hours > v_allowance then raise exception 'exceeds_retainer_allowance'; end if;

  insert into public.retainer_usage (firm_id, retainer_agreement_id, time_entry_id, hours)
  values (p_firm_id, p_retainer_id, p_time_entry_id, v_hours);

  update public.retainer_agreements
  set hours_used = hours_used + v_hours, updated_at = now()
  where id = p_retainer_id;

  perform public.log_audit_event(p_firm_id, 'retainer.usage', 'retainer_agreement', p_retainer_id,
    jsonb_build_object('time_entry_id', p_time_entry_id, 'hours', v_hours));
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.trust_accounts enable row level security;
alter table public.client_fund_accounts enable row level security;
alter table public.fund_ledger_entries enable row level security;
alter table public.retainer_agreements enable row level security;
alter table public.retainer_usage enable row level security;

create policy trust_accounts_select on public.trust_accounts for select to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'trust.read'));

create policy client_fund_accounts_select on public.client_fund_accounts for select to authenticated
  using (public.user_can_access_client_fund_account(firm_id, id));

create policy fund_ledger_select on public.fund_ledger_entries for select to authenticated
  using (public.user_can_access_client_fund_account(firm_id, client_fund_account_id));

create policy retainer_agreements_select on public.retainer_agreements for select to authenticated
  using (public.user_can_access_retainer(firm_id, id));

create policy retainer_usage_select on public.retainer_usage for select to authenticated
  using (public.user_can_access_retainer(firm_id, retainer_agreement_id));

create trigger client_fund_accounts_set_updated_at before update on public.client_fund_accounts
for each row execute function public.set_updated_at();

create trigger retainer_agreements_set_updated_at before update on public.retainer_agreements
for each row execute function public.set_updated_at();

grant select on public.trust_accounts to authenticated;
grant select on public.client_fund_accounts to authenticated;
grant select on public.fund_ledger_entries to authenticated;
grant select on public.retainer_agreements to authenticated;
grant select on public.retainer_usage to authenticated;

grant execute on function public.user_can_access_client_fund_account(uuid, uuid) to authenticated;
grant execute on function public.user_can_access_retainer(uuid, uuid) to authenticated;
grant execute on function public.create_client_fund_account(uuid, uuid, uuid, text) to authenticated;
grant execute on function public.post_client_fund_entry(uuid, uuid, public.fund_ledger_entry_type, numeric, text, date, text, text) to authenticated;
grant execute on function public.apply_client_fund_to_invoice(uuid, uuid, uuid, numeric, text, text) to authenticated;
grant execute on function public.create_retainer_agreement(uuid, uuid, text, numeric, numeric, date, date, numeric) to authenticated;
grant execute on function public.allocate_time_to_retainer(uuid, uuid, uuid) to authenticated;