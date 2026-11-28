-- Phase 2 — Manual subscription payments (methods, submissions, verification, activation)

create type public.platform_payment_method_type as enum ('gcash', 'maya', 'qrph', 'bank', 'custom');

create type public.platform_payment_submission_status as enum (
  'pending_verification',
  'under_review',
  'info_required',
  'approved',
  'rejected',
  'cancelled',
  'reversed'
);

alter table public.firm_subscription_profiles
  add column if not exists subscription_period_ends_at timestamptz;

create table public.platform_payment_methods (
  id uuid primary key default gen_random_uuid(),
  method_type public.platform_payment_method_type not null default 'custom',
  name text not null,
  account_holder text not null default '',
  account_number text not null default '',
  bank_name text,
  instructions text not null default '',
  notes text,
  sort_order int not null default 0,
  enabled boolean not null default false,
  archived boolean not null default false,
  qr_storage_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);

create trigger platform_payment_methods_set_updated_at
before update on public.platform_payment_methods
for each row execute function public.set_updated_at();

create table public.platform_payment_submissions (
  id uuid primary key default gen_random_uuid(),
  reference text not null,
  firm_id uuid not null references public.firms (id) on delete cascade,
  plan_id text not null,
  plan_name text not null,
  billing_cycle text not null check (billing_cycle in ('monthly', 'annual')),
  payment_method_id uuid references public.platform_payment_methods (id) on delete set null,
  payment_method_name text not null,
  sender_name text not null,
  transaction_ref text not null,
  expected_amount_php numeric(12, 2) not null check (expected_amount_php >= 0),
  submitted_amount_php numeric(12, 2) not null check (submitted_amount_php >= 0),
  paid_on date not null default current_date,
  status public.platform_payment_submission_status not null default 'pending_verification',
  proof_storage_path text,
  proof_file_name text,
  remarks text,
  admin_remarks text,
  invoice_id uuid references public.platform_subscription_invoices (id) on delete set null,
  submitted_by uuid references auth.users (id),
  reviewed_by uuid references auth.users (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint platform_payment_submissions_reference_unique unique (reference)
);

create index platform_payment_submissions_firm_idx on public.platform_payment_submissions (firm_id, created_at desc);
create index platform_payment_submissions_status_idx on public.platform_payment_submissions (status, created_at desc);

create trigger platform_payment_submissions_set_updated_at
before update on public.platform_payment_submissions
for each row execute function public.set_updated_at();

alter table public.platform_payment_methods enable row level security;
alter table public.platform_payment_submissions enable row level security;

create policy platform_payment_methods_admin on public.platform_payment_methods
  for all to authenticated
  using (public.is_profile_active() and public.is_platform_admin())
  with check (public.is_profile_active() and public.is_platform_admin());

create policy platform_payment_submissions_admin on public.platform_payment_submissions
  for all to authenticated
  using (public.is_profile_active() and public.is_platform_admin())
  with check (public.is_profile_active() and public.is_platform_admin());

create policy platform_payment_submissions_firm_select on public.platform_payment_submissions
  for select to authenticated
  using (
    public.is_profile_active()
    and public.has_active_firm_membership(firm_id)
    and public.has_permission(firm_id, 'settings.read')
  );

-- ---------------------------------------------------------------------------
-- Storage — payment proofs (firm upload) and QR codes (admin)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('platform-payment-proofs', 'platform-payment-proofs', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('platform-payment-qr', 'platform-payment-qr', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy platform_payment_proofs_insert on storage.objects for insert to authenticated
with check (
  bucket_id = 'platform-payment-proofs'
  and exists (
    select 1 from public.firm_memberships fm
    where fm.user_id = auth.uid()
      and fm.status = 'active'
      and fm.firm_id::text = (storage.foldername(name))[1]
      and public.has_permission(fm.firm_id, 'settings.update')
  )
);

create policy platform_payment_proofs_select on storage.objects for select to authenticated
using (
  bucket_id = 'platform-payment-proofs'
  and (
    public.is_platform_admin()
    or (storage.foldername(name))[1] in (
      select fm.firm_id::text from public.firm_memberships fm
      where fm.user_id = auth.uid() and fm.status = 'active'
    )
  )
);

create policy platform_payment_qr_select on storage.objects for select to authenticated
using (bucket_id = 'platform-payment-qr');

create policy platform_payment_qr_admin on storage.objects for all to authenticated
using (bucket_id = 'platform-payment-qr' and public.is_platform_admin())
with check (bucket_id = 'platform-payment-qr' and public.is_platform_admin());

-- ---------------------------------------------------------------------------
-- Reference generator
-- ---------------------------------------------------------------------------

create or replace function public.platform_next_payment_reference()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year text := to_char(now(), 'YYYY');
  v_seq int;
begin
  select count(*)::int + 1 into v_seq
  from public.platform_payment_submissions
  where extract(year from created_at) = extract(year from now());
  return 'PAY-' || v_year || '-' || lpad(v_seq::text, 4, '0');
end;
$$;

-- ---------------------------------------------------------------------------
-- Seed default payment methods (disabled until admin configures)
-- ---------------------------------------------------------------------------

insert into public.platform_payment_methods (method_type, name, instructions, sort_order, enabled)
select v.method_type, v.name, v.instructions, v.sort_order, false
from (
  values
    ('gcash'::public.platform_payment_method_type, 'GCash', 'Scan the QR code using GCash. Upload proof and reference number after payment.', 1),
    ('maya'::public.platform_payment_method_type, 'Maya', 'Pay via Maya and upload proof with the transaction reference.', 2),
    ('qrph'::public.platform_payment_method_type, 'QR Ph', 'Scan QR Ph with your supported banking app.', 3),
    ('bank'::public.platform_payment_method_type, 'Bank Transfer', 'Transfer to the configured account. Include firm name in the deposit reference.', 4)
) as v(method_type, name, instructions, sort_order)
where not exists (select 1 from public.platform_payment_methods limit 1);

-- ---------------------------------------------------------------------------
-- RPCs — payment methods
-- ---------------------------------------------------------------------------

create or replace function public.platform_list_payment_methods(p_include_archived boolean default false)
returns setof public.platform_payment_methods
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;
  return query
  select *
  from public.platform_payment_methods m
  where p_include_archived or not m.archived
  order by m.sort_order, m.name;
end;
$$;

create or replace function public.platform_upsert_payment_method(
  p_id uuid,
  p_method_type public.platform_payment_method_type,
  p_name text,
  p_account_holder text default '',
  p_account_number text default '',
  p_bank_name text default null,
  p_instructions text default '',
  p_notes text default null,
  p_sort_order int default 0,
  p_enabled boolean default false,
  p_archived boolean default false,
  p_qr_storage_path text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := p_id;
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;

  if v_id is null then
    insert into public.platform_payment_methods (
      method_type, name, account_holder, account_number, bank_name, instructions, notes,
      sort_order, enabled, archived, qr_storage_path, updated_by
    ) values (
      p_method_type, trim(p_name), coalesce(p_account_holder, ''), coalesce(p_account_number, ''),
      nullif(trim(p_bank_name), ''), coalesce(p_instructions, ''), nullif(trim(p_notes), ''),
      coalesce(p_sort_order, 0), coalesce(p_enabled, false), coalesce(p_archived, false),
      nullif(trim(p_qr_storage_path), ''), auth.uid()
    )
    returning id into v_id;
  else
    update public.platform_payment_methods set
      method_type = p_method_type,
      name = trim(p_name),
      account_holder = coalesce(p_account_holder, ''),
      account_number = coalesce(p_account_number, ''),
      bank_name = nullif(trim(p_bank_name), ''),
      instructions = coalesce(p_instructions, ''),
      notes = nullif(trim(p_notes), ''),
      sort_order = coalesce(p_sort_order, 0),
      enabled = coalesce(p_enabled, false),
      archived = coalesce(p_archived, false),
      qr_storage_path = nullif(trim(p_qr_storage_path), ''),
      updated_by = auth.uid()
    where id = v_id;
    if not found then
      raise exception 'payment_method_not_found';
    end if;
  end if;

  return v_id;
end;
$$;

create or replace function public.firm_list_enabled_payment_methods()
returns table (
  id uuid,
  method_type public.platform_payment_method_type,
  name text,
  account_holder text,
  account_number text,
  bank_name text,
  instructions text,
  qr_storage_path text,
  sort_order int
)
language sql
stable
security definer
set search_path = public
as $$
  select
    m.id,
    m.method_type,
    m.name,
    m.account_holder,
    m.account_number,
    m.bank_name,
    m.instructions,
    m.qr_storage_path,
    m.sort_order
  from public.platform_payment_methods m
  where m.enabled and not m.archived
  order by m.sort_order, m.name;
$$;

-- ---------------------------------------------------------------------------
-- Submit payment (firm) — does not activate subscription
-- ---------------------------------------------------------------------------

create or replace function public.submit_firm_subscription_payment(
  p_firm_id uuid,
  p_plan_id text,
  p_plan_name text,
  p_billing_cycle text,
  p_payment_method_id uuid,
  p_sender_name text,
  p_transaction_ref text,
  p_expected_amount_php numeric,
  p_submitted_amount_php numeric,
  p_paid_on date default current_date,
  p_remarks text default null,
  p_proof_file_name text default null,
  p_proof_storage_path text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ref text;
  v_method_name text;
  v_sub_id uuid;
  v_pending int;
begin
  if not public.has_active_firm_membership(p_firm_id) then
    raise exception 'not_a_member';
  end if;
  if not public.has_permission(p_firm_id, 'settings.update') then
    raise exception 'missing_permission';
  end if;

  select m.name into v_method_name
  from public.platform_payment_methods m
  where m.id = p_payment_method_id and m.enabled and not m.archived;
  if v_method_name is null then
    raise exception 'payment_method_unavailable';
  end if;

  select count(*)::int into v_pending
  from public.platform_payment_submissions s
  where s.firm_id = p_firm_id
    and s.status in ('pending_verification', 'under_review', 'info_required');

  if v_pending > 0 then
    raise exception 'pending_payment_exists';
  end if;

  v_ref := public.platform_next_payment_reference();

  insert into public.platform_payment_submissions (
    reference, firm_id, plan_id, plan_name, billing_cycle,
    payment_method_id, payment_method_name, sender_name, transaction_ref,
    expected_amount_php, submitted_amount_php, paid_on, remarks,
    proof_file_name, proof_storage_path, submitted_by
  ) values (
    v_ref, p_firm_id, trim(p_plan_id), trim(p_plan_name), p_billing_cycle,
    p_payment_method_id, v_method_name, trim(p_sender_name), trim(p_transaction_ref),
    p_expected_amount_php, p_submitted_amount_php, coalesce(p_paid_on, current_date),
    nullif(trim(p_remarks), ''), nullif(trim(p_proof_file_name), ''), nullif(trim(p_proof_storage_path), ''),
    auth.uid()
  )
  returning id into v_sub_id;

  update public.firm_subscription_profiles
  set billing_status = 'payment_pending', updated_by = auth.uid()
  where firm_id = p_firm_id
    and billing_status is distinct from 'active'::public.firm_billing_status;

  perform public.log_audit_event(
    p_firm_id,
    'subscription.payment_submitted',
    'platform_payment_submission',
    v_sub_id,
    jsonb_build_object('reference', v_ref, 'amount_php', p_submitted_amount_php)
  );

  return jsonb_build_object('id', v_sub_id, 'reference', v_ref);
end;
$$;

-- ---------------------------------------------------------------------------
-- List / get submissions
-- ---------------------------------------------------------------------------

create or replace function public.firm_list_payment_submissions(p_firm_id uuid, p_limit int default 25)
returns setof public.platform_payment_submissions
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.has_active_firm_membership(p_firm_id) or not public.has_permission(p_firm_id, 'settings.read') then
    raise exception 'missing_permission';
  end if;
  return query
  select *
  from public.platform_payment_submissions s
  where s.firm_id = p_firm_id
  order by s.created_at desc
  limit greatest(least(coalesce(p_limit, 25), 100), 1);
end;
$$;

create or replace function public.firm_get_payment_submission(p_firm_id uuid, p_reference text)
returns public.platform_payment_submissions
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row public.platform_payment_submissions;
begin
  if not public.has_active_firm_membership(p_firm_id) or not public.has_permission(p_firm_id, 'settings.read') then
    raise exception 'missing_permission';
  end if;
  select * into v_row
  from public.platform_payment_submissions
  where firm_id = p_firm_id and reference = p_reference;
  if not found then
    raise exception 'payment_submission_not_found';
  end if;
  return v_row;
end;
$$;

create or replace function public.platform_list_payment_submissions(
  p_status public.platform_payment_submission_status default null,
  p_limit int default 100
)
returns table (
  id uuid,
  reference text,
  firm_id uuid,
  firm_name text,
  plan_id text,
  plan_name text,
  billing_cycle text,
  payment_method_name text,
  expected_amount_php numeric,
  submitted_amount_php numeric,
  transaction_ref text,
  paid_on date,
  status public.platform_payment_submission_status,
  submitted_at timestamptz,
  proof_file_name text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;

  return query
  select
    s.id,
    s.reference,
    s.firm_id,
    f.name,
    s.plan_id,
    s.plan_name,
    s.billing_cycle,
    s.payment_method_name,
    s.expected_amount_php,
    s.submitted_amount_php,
    s.transaction_ref,
    s.paid_on,
    s.status,
    s.created_at,
    s.proof_file_name
  from public.platform_payment_submissions s
  join public.firms f on f.id = s.firm_id
  where p_status is null or s.status = p_status
  order by s.created_at desc
  limit greatest(least(coalesce(p_limit, 100), 200), 1);
end;
$$;

-- ---------------------------------------------------------------------------
-- Review — approve activates / extends subscription
-- ---------------------------------------------------------------------------

create or replace function public.platform_review_payment_submission(
  p_submission_id uuid,
  p_action text,
  p_admin_remarks text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub public.platform_payment_submissions;
  v_prof public.firm_subscription_profiles%rowtype;
  v_base timestamptz;
  v_new_end timestamptz;
  v_interval interval;
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;

  select * into v_sub from public.platform_payment_submissions where id = p_submission_id for update;
  if not found then
    raise exception 'payment_submission_not_found';
  end if;

  if p_action = 'reject' then
    update public.platform_payment_submissions set
      status = 'rejected',
      admin_remarks = nullif(trim(p_admin_remarks), ''),
      reviewed_by = auth.uid(),
      reviewed_at = now()
    where id = p_submission_id;

    perform public.log_audit_event(
      v_sub.firm_id, 'subscription.payment_rejected', 'platform_payment_submission', p_submission_id,
      jsonb_build_object('reference', v_sub.reference)
    );
    return jsonb_build_object('status', 'rejected');
  end if;

  if p_action = 'request_info' then
    update public.platform_payment_submissions set
      status = 'info_required',
      admin_remarks = nullif(trim(p_admin_remarks), ''),
      reviewed_by = auth.uid(),
      reviewed_at = now()
    where id = p_submission_id;
    return jsonb_build_object('status', 'info_required');
  end if;

  if p_action <> 'approve' then
    raise exception 'invalid_action';
  end if;

  if v_sub.status = 'approved' then
    raise exception 'already_approved';
  end if;

  select * into v_prof from public.firm_subscription_profiles where firm_id = v_sub.firm_id for update;

  v_interval := case when v_sub.billing_cycle = 'annual' then interval '1 year' else interval '1 month' end;

  if v_prof.account_type = 'trial' and v_prof.trial_ends_at is not null and v_prof.trial_ends_at > now() then
    v_base := v_prof.trial_ends_at;
  elsif v_prof.subscription_period_ends_at is not null and v_prof.subscription_period_ends_at > now() then
    v_base := v_prof.subscription_period_ends_at;
  else
    v_base := now();
  end if;

  v_new_end := v_base + v_interval;

  update public.firm_subscription_profiles set
    account_type = case when account_type = 'partner' then account_type else 'standard'::public.firm_account_type end,
    billing_status = 'active',
    subscription_period_ends_at = v_new_end,
    subscription_plan = v_sub.plan_id,
    billing_interval = v_sub.billing_cycle,
    updated_by = auth.uid()
  where firm_id = v_sub.firm_id;

  update public.platform_payment_submissions set
    status = 'approved',
    admin_remarks = nullif(trim(p_admin_remarks), ''),
    reviewed_by = auth.uid(),
    reviewed_at = now()
  where id = p_submission_id;

  if v_sub.invoice_id is not null then
    perform public.platform_mark_invoice_paid(v_sub.invoice_id);
  end if;

  perform public.log_audit_event(
    v_sub.firm_id,
    'subscription.payment_approved',
    'platform_payment_submission',
    p_submission_id,
    jsonb_build_object(
      'reference', v_sub.reference,
      'subscription_period_ends_at', v_new_end,
      'billing_cycle', v_sub.billing_cycle
    )
  );

  return jsonb_build_object(
    'status', 'approved',
    'subscription_period_ends_at', v_new_end
  );
end;
$$;

-- Merge trial fields into get_firm_subscription (preserves Phase 2 trial registration)
create or replace function public.get_firm_subscription(p_firm_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row public.firm_subscription_profiles%rowtype;
  v_active int;
  v_trial_days int;
  v_pending_ref text;
begin
  if not public.has_active_firm_membership(p_firm_id) then
    raise exception 'not_a_member';
  end if;
  if not public.has_permission(p_firm_id, 'settings.read') then
    raise exception 'missing_permission';
  end if;

  select * into v_row from public.firm_subscription_profiles where firm_id = p_firm_id;
  if not found then
    insert into public.firm_subscription_profiles (firm_id) values (p_firm_id)
    returning * into v_row;
  end if;

  select count(*)::int into v_active
  from public.firm_memberships fm
  where fm.firm_id = p_firm_id and fm.status = 'active';

  if v_row.trial_ends_at is not null and v_row.trial_started_at is not null then
    v_trial_days := greatest(0, ceil(extract(epoch from (v_row.trial_ends_at - now())) / 86400.0))::int;
  else
    v_trial_days := null;
  end if;

  select s.reference into v_pending_ref
  from public.platform_payment_submissions s
  where s.firm_id = p_firm_id
    and s.status in ('pending_verification', 'under_review', 'info_required')
  order by s.created_at desc
  limit 1;

  return jsonb_build_object(
    'account_type', v_row.account_type,
    'seat_limit', v_row.seat_limit,
    'monthly_amount_php', v_row.monthly_amount_php,
    'billing_status', v_row.billing_status,
    'active_member_count', v_active,
    'subscription_plan', v_row.subscription_plan,
    'billing_interval', v_row.billing_interval,
    'subscription_currency', v_row.subscription_currency,
    'selected_addons', v_row.selected_addons,
    'trial_started_at', v_row.trial_started_at,
    'trial_ends_at', v_row.trial_ends_at,
    'subscription_period_ends_at', v_row.subscription_period_ends_at,
    'trial_days_remaining', v_trial_days,
    'pending_payment_reference', v_pending_ref,
    'is_trialing',
      v_row.account_type = 'trial'
      and v_row.trial_ends_at is not null
      and v_row.trial_ends_at > now()
      and v_row.billing_status is distinct from 'active'::public.firm_billing_status,
    'trial_expired',
      v_row.account_type = 'trial'
      and v_row.trial_ends_at is not null
      and v_row.trial_ends_at <= now()
      and v_row.billing_status is distinct from 'active'::public.firm_billing_status
  );
end;
$$;

create or replace function public.firm_attach_payment_proof(
  p_firm_id uuid,
  p_reference text,
  p_proof_file_name text,
  p_proof_storage_path text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_active_firm_membership(p_firm_id) or not public.has_permission(p_firm_id, 'settings.update') then
    raise exception 'missing_permission';
  end if;
  update public.platform_payment_submissions
  set
    proof_file_name = nullif(trim(p_proof_file_name), ''),
    proof_storage_path = nullif(trim(p_proof_storage_path), '')
  where firm_id = p_firm_id and reference = p_reference
    and status in ('pending_verification', 'under_review', 'info_required');
  if not found then
    raise exception 'payment_submission_not_found';
  end if;
end;
$$;

grant execute on function public.platform_list_payment_methods(boolean) to authenticated;
grant execute on function public.platform_upsert_payment_method(uuid, public.platform_payment_method_type, text, text, text, text, text, text, int, boolean, boolean, text) to authenticated;
grant execute on function public.firm_list_enabled_payment_methods() to authenticated;
grant execute on function public.submit_firm_subscription_payment(uuid, text, text, text, uuid, text, text, numeric, numeric, date, text, text, text) to authenticated;
grant execute on function public.firm_attach_payment_proof(uuid, text, text, text) to authenticated;
grant execute on function public.firm_list_payment_submissions(uuid, int) to authenticated;
grant execute on function public.firm_get_payment_submission(uuid, text) to authenticated;
grant execute on function public.platform_list_payment_submissions(public.platform_payment_submission_status, int) to authenticated;
grant execute on function public.platform_review_payment_submission(uuid, text, text) to authenticated;