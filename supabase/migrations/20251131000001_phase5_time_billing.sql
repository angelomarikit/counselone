-- CounselOne Phase 5 — M04 Time entries & billing (MVP)

create type public.invoice_status as enum ('draft', 'issued', 'partially_paid', 'paid', 'void');

-- ---------------------------------------------------------------------------
-- Rates
-- ---------------------------------------------------------------------------

create table public.billing_rates (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  matter_id uuid references public.matters (id) on delete cascade,
  label text not null default 'Standard',
  rate_per_hour numeric(18, 2) not null check (rate_per_hour >= 0),
  currency char(3) not null default 'PHP',
  effective_from date not null default current_date,
  created_at timestamptz not null default now()
);

create index billing_rates_firm_idx on public.billing_rates (firm_id);

-- ---------------------------------------------------------------------------
-- Time entries
-- ---------------------------------------------------------------------------

create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  matter_id uuid not null references public.matters (id) on delete cascade,
  user_id uuid not null references auth.users (id),
  entry_date date not null default current_date,
  duration_minutes int not null check (duration_minutes > 0),
  activity text,
  description text,
  billable boolean not null default true,
  currency char(3) not null,
  rate_per_hour numeric(18, 2) not null,
  amount numeric(18, 2) not null,
  invoice_line_id uuid,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index time_entries_firm_matter_idx on public.time_entries (firm_id, matter_id);
create index time_entries_unbilled_idx on public.time_entries (firm_id, matter_id)
  where billable and invoice_line_id is null;

-- ---------------------------------------------------------------------------
-- Invoices
-- ---------------------------------------------------------------------------

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  matter_id uuid not null references public.matters (id) on delete cascade,
  client_contact_id uuid references public.contacts (id) on delete set null,
  status public.invoice_status not null default 'draft',
  invoice_number text,
  currency char(3) not null,
  subtotal numeric(18, 2) not null default 0,
  tax_amount numeric(18, 2) not null default 0,
  total numeric(18, 2) not null default 0,
  amount_paid numeric(18, 2) not null default 0,
  issue_date date,
  due_date date,
  notes text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint invoices_firm_number_unique unique (firm_id, invoice_number)
);

create index invoices_firm_status_idx on public.invoices (firm_id, status);

create table public.invoice_lines (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  time_entry_id uuid references public.time_entries (id) on delete set null,
  description text not null,
  quantity_hours numeric(18, 4) not null default 1,
  unit_price numeric(18, 2) not null,
  line_total numeric(18, 2) not null,
  sort_order int not null default 0,
  constraint invoice_lines_time_entry_unique unique (time_entry_id)
);

create index invoice_lines_invoice_idx on public.invoice_lines (invoice_id);

alter table public.time_entries
  add constraint time_entries_invoice_line_fkey
  foreign key (invoice_line_id) references public.invoice_lines (id) on delete set null;

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  amount numeric(18, 2) not null check (amount > 0),
  currency char(3) not null,
  paid_on date not null default current_date,
  method text not null default 'manual',
  reference text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  payment_id uuid not null references public.payments (id) on delete cascade,
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  amount numeric(18, 2) not null check (amount > 0),
  created_at timestamptz not null default now()
);

create index payment_allocations_invoice_idx on public.payment_allocations (invoice_id);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.resolve_billing_rate(
  p_firm_id uuid,
  p_user_id uuid,
  p_matter_id uuid
)
returns table (rate_per_hour numeric, currency char(3))
language sql
stable
security definer
set search_path = public
as $$
  select br.rate_per_hour, br.currency
  from public.billing_rates br
  where br.firm_id = p_firm_id
    and (br.matter_id = p_matter_id or (br.matter_id is null and br.user_id = p_user_id) or (br.matter_id is null and br.user_id is null))
  order by
    case when br.matter_id is not null then 0 when br.user_id is not null then 1 else 2 end,
    br.effective_from desc
  limit 1;
$$;

create or replace function public.user_can_access_invoice(p_firm_id uuid, p_invoice_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.invoices i
    where i.id = p_invoice_id
      and i.firm_id = p_firm_id
      and public.has_active_firm_membership(p_firm_id)
      and public.has_permission(p_firm_id, 'billing.read')
      and public.user_can_access_matter(p_firm_id, i.matter_id)
  );
$$;

create or replace function public.next_invoice_number(p_firm_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  y text := to_char(current_date, 'YYYY');
  n int;
begin
  select count(*) + 1 into n
  from public.invoices
  where firm_id = p_firm_id
    and invoice_number is not null
    and invoice_number like 'INV-' || y || '-%';
  return 'INV-' || y || '-' || lpad(n::text, 4, '0');
end;
$$;

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

insert into public.permissions (code, resource, action, description) values
  ('time.read', 'time', 'read', 'View time entries'),
  ('time.create', 'time', 'create', 'Record time'),
  ('time.edit', 'time', 'edit', 'Edit unbilled time'),
  ('billing.read', 'billing', 'read', 'View invoices and balances'),
  ('billing.create', 'billing', 'create', 'Create draft invoices'),
  ('billing.issue', 'billing', 'issue', 'Issue invoices'),
  ('billing.record_payment', 'billing', 'record_payment', 'Record invoice payments'),
  ('billing.void', 'billing', 'void', 'Void invoices')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in (
  'time.read', 'time.create', 'time.edit',
  'billing.read', 'billing.create', 'billing.issue', 'billing.record_payment', 'billing.void'
)
where r.code in ('managing_partner', 'firm_admin', 'accounting_officer')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in ('time.read', 'time.create', 'time.edit', 'billing.read')
where r.code in ('lawyer', 'paralegal')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

create or replace function public.create_time_entry(
  p_firm_id uuid,
  p_matter_id uuid,
  p_duration_minutes int,
  p_description text default null,
  p_activity text default null,
  p_entry_date date default current_date,
  p_billable boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_rate numeric(18, 2);
  v_currency char(3);
  v_amount numeric(18, 2);
  v_id uuid;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if not public.has_permission(p_firm_id, 'time.create') then raise exception 'missing_time_create'; end if;
  if not public.user_can_access_matter(p_firm_id, p_matter_id) then raise exception 'matter_access_denied'; end if;
  if p_duration_minutes is null or p_duration_minutes <= 0 then raise exception 'invalid_duration'; end if;

  select f.default_currency into v_currency from public.firms f where f.id = p_firm_id;
  select r.rate_per_hour, r.currency into v_rate, v_currency
  from public.resolve_billing_rate(p_firm_id, v_user, p_matter_id) r
  limit 1;

  if v_rate is null then
    v_rate := 2000;
    if v_currency is null then v_currency := 'PHP'; end if;
  end if;

  v_amount := round((p_duration_minutes::numeric / 60) * v_rate, 2);

  insert into public.time_entries (
    firm_id, matter_id, user_id, entry_date, duration_minutes, activity, description,
    billable, currency, rate_per_hour, amount, created_by
  ) values (
    p_firm_id, p_matter_id, v_user, coalesce(p_entry_date, current_date), p_duration_minutes,
    nullif(trim(coalesce(p_activity, '')), ''),
    nullif(trim(coalesce(p_description, '')), ''),
    coalesce(p_billable, true), v_currency, v_rate, v_amount, v_user
  ) returning id into v_id;

  perform public.log_audit_event(p_firm_id, 'time_entry.created', 'time_entry', v_id, jsonb_build_object('matter_id', p_matter_id));
  return v_id;
end;
$$;

create or replace function public.create_draft_invoice_from_time(
  p_firm_id uuid,
  p_matter_id uuid,
  p_time_entry_ids uuid[]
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
    where te.id = any(p_time_entry_ids)
      and te.firm_id = p_firm_id
      and te.matter_id = p_matter_id
      and te.billable
      and te.invoice_line_id is null
    for update
  loop
    insert into public.invoice_lines (
      firm_id, invoice_id, time_entry_id, description, quantity_hours, unit_price, line_total
    ) values (
      p_firm_id,
      v_invoice_id,
      v_te.id,
      coalesce(v_te.description, v_te.activity, 'Professional services'),
      round(v_te.duration_minutes::numeric / 60, 4),
      v_te.rate_per_hour,
      v_te.amount
    ) returning id into v_line_id;

    update public.time_entries set invoice_line_id = v_line_id, updated_at = now() where id = v_te.id;
    v_subtotal := v_subtotal + v_te.amount;
  end loop;

  if v_subtotal = 0 then
    delete from public.invoices where id = v_invoice_id;
    raise exception 'no_eligible_time_entries';
  end if;

  update public.invoices
  set subtotal = v_subtotal, total = v_subtotal, updated_at = now()
  where id = v_invoice_id;

  perform public.log_audit_event(p_firm_id, 'invoice.draft_created', 'invoice', v_invoice_id, '{}'::jsonb);
  return v_invoice_id;
end;
$$;

create or replace function public.issue_invoice(p_firm_id uuid, p_invoice_id uuid, p_due_date date default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_num text;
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

  perform public.log_audit_event(p_firm_id, 'payment.recorded', 'invoice', p_invoice_id, jsonb_build_object('amount', p_amount));
  return v_payment_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.billing_rates enable row level security;
alter table public.time_entries enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_lines enable row level security;
alter table public.payments enable row level security;
alter table public.payment_allocations enable row level security;

create policy time_entries_select on public.time_entries for select to authenticated
  using (
    public.has_active_firm_membership(firm_id)
    and public.has_permission(firm_id, 'time.read')
    and public.user_can_access_matter(firm_id, matter_id)
  );

create policy invoices_select on public.invoices for select to authenticated
  using (public.user_can_access_invoice(firm_id, id));

create policy invoice_lines_select on public.invoice_lines for select to authenticated
  using (public.user_can_access_invoice(firm_id, invoice_id));

create policy payments_select on public.payments for select to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'billing.read'));

create policy payment_allocations_select on public.payment_allocations for select to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'billing.read'));

create policy billing_rates_select on public.billing_rates for select to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'billing.read'));

create trigger time_entries_set_updated_at before update on public.time_entries
for each row execute function public.set_updated_at();

create trigger invoices_set_updated_at before update on public.invoices
for each row execute function public.set_updated_at();

grant select on public.billing_rates to authenticated;
grant select, insert, update on public.time_entries to authenticated;
grant select, insert, update on public.invoices to authenticated;
grant select, insert on public.invoice_lines to authenticated;
grant select, insert on public.payments to authenticated;
grant select, insert on public.payment_allocations to authenticated;

grant execute on function public.create_time_entry(uuid, uuid, int, text, text, date, boolean) to authenticated;
grant execute on function public.create_draft_invoice_from_time(uuid, uuid, uuid[]) to authenticated;
grant execute on function public.issue_invoice(uuid, uuid, date) to authenticated;
grant execute on function public.record_invoice_payment(uuid, uuid, numeric, text, text, date) to authenticated;
grant execute on function public.resolve_billing_rate(uuid, uuid, uuid) to authenticated;
grant execute on function public.user_can_access_invoice(uuid, uuid) to authenticated;
grant execute on function public.next_invoice_number(uuid) to authenticated;