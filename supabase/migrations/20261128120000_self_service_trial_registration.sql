-- Self-service registration — 15-day trial workspace provisioning

alter table public.firm_subscription_profiles
  add column if not exists subscription_plan text,
  add column if not exists billing_interval text,
  add column if not exists subscription_currency char(3),
  add column if not exists selected_addons jsonb not null default '[]'::jsonb,
  add column if not exists pricing_snapshot jsonb not null default '{}'::jsonb,
  add column if not exists trial_started_at timestamptz,
  add column if not exists trial_ends_at timestamptz;

create or replace function public.slugify_firm_name(p_name text)
returns text
language plpgsql
immutable
as $$
declare
  v_base text;
  v_slug text;
  v_suffix int := 0;
begin
  v_base := lower(regexp_replace(trim(coalesce(p_name, '')), '[^a-zA-Z0-9]+', '-', 'g'));
  v_base := trim(both '-' from v_base);
  if v_base = '' then
    v_base := 'firm';
  end if;
  v_base := left(v_base, 48);
  v_slug := v_base;
  while exists (select 1 from public.firms f where f.slug = v_slug) loop
    v_suffix := v_suffix + 1;
    v_slug := v_base || '-' || v_suffix::text;
  end loop;
  return v_slug;
end;
$$;

create or replace function public.map_registration_role_to_code(p_role text)
returns text
language sql
immutable
as $$
  select case trim(coalesce(p_role, ''))
    when 'Firm Owner' then 'managing_partner'
    when 'Managing Partner' then 'managing_partner'
    when 'Partner' then 'managing_partner'
    when 'Firm Administrator' then 'firm_admin'
    when 'Lawyer / Attorney' then 'lawyer'
    when 'Paralegal' then 'paralegal'
    when 'Legal Secretary' then 'legal_secretary'
    when 'Accounting Officer' then 'accounting_officer'
    else 'managing_partner'
  end;
$$;

create or replace function public.provision_self_service_trial_workspace(
  p_firm_name text,
  p_full_name text,
  p_phone text default null,
  p_job_title text default null,
  p_country text default null,
  p_team_size text default null,
  p_goals text default null,
  p_subscription_plan text default 'professional',
  p_seat_limit int default 1,
  p_billing_interval text default 'monthly',
  p_subscription_currency char(3) default 'PHP',
  p_selected_addons jsonb default '[]'::jsonb,
  p_pricing_snapshot jsonb default '{}'::jsonb,
  p_timezone text default 'Asia/Manila'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text;
  v_confirmed timestamptz;
  v_firm_id uuid;
  v_membership_id uuid;
  v_role_id uuid;
  v_role_code text;
  v_slug text;
  v_seats int;
  v_trial_start timestamptz := now();
  v_trial_end timestamptz := now() + interval '15 days';
begin
  if v_user_id is null then
    raise exception 'not_authenticated';
  end if;
  if not public.is_profile_active() then
    raise exception 'profile_inactive';
  end if;

  select u.email, u.email_confirmed_at into v_email, v_confirmed
  from auth.users u
  where u.id = v_user_id;

  if v_confirmed is null then
    raise exception 'email_not_verified';
  end if;

  select fm.firm_id into v_firm_id
  from public.firm_memberships fm
  where fm.user_id = v_user_id and fm.status = 'active'
  order by fm.joined_at nulls last, fm.created_at
  limit 1;

  if v_firm_id is not null then
    return jsonb_build_object(
      'firm_id', v_firm_id,
      'already_provisioned', true,
      'trial_ends_at', (select trial_ends_at from public.firm_subscription_profiles where firm_id = v_firm_id)
    );
  end if;

  if trim(coalesce(p_firm_name, '')) = '' then
    raise exception 'firm_name_required';
  end if;

  v_seats := greatest(1, least(coalesce(p_seat_limit, 1), 250));
  v_slug := public.slugify_firm_name(p_firm_name);
  v_role_code := public.map_registration_role_to_code(p_job_title);

  insert into public.firms (
    name, slug, legal_name, default_currency, timezone, created_by
  )
  values (
    trim(p_firm_name),
    v_slug,
    trim(p_firm_name),
    coalesce(nullif(upper(trim(p_subscription_currency)), ''), 'PHP'),
    coalesce(nullif(trim(p_timezone), ''), 'Asia/Manila'),
    v_user_id
  )
  returning id into v_firm_id;

  insert into public.firm_memberships (firm_id, user_id, status, joined_at)
  values (v_firm_id, v_user_id, 'active', now())
  returning id into v_membership_id;

  select id into v_role_id from public.roles where code = v_role_code and is_system = true limit 1;
  if v_role_id is null then
    select id into v_role_id from public.roles where code = 'managing_partner' limit 1;
  end if;

  insert into public.membership_roles (membership_id, role_id, assigned_by)
  values (v_membership_id, v_role_id, v_user_id);

  update public.profiles
  set
    full_name = coalesce(nullif(trim(p_full_name), ''), full_name),
    phone = coalesce(nullif(trim(p_phone), ''), phone),
    job_title = coalesce(nullif(trim(p_job_title), ''), job_title),
    updated_at = now()
  where id = v_user_id;

  update public.firm_subscription_profiles
  set
    account_type = 'trial',
    billing_status = 'none',
    seat_limit = v_seats,
    subscription_plan = nullif(trim(p_subscription_plan), ''),
    billing_interval = coalesce(nullif(trim(p_billing_interval), ''), 'monthly'),
    subscription_currency = coalesce(nullif(upper(trim(p_subscription_currency)), ''), 'PHP'),
    selected_addons = coalesce(p_selected_addons, '[]'::jsonb),
    pricing_snapshot = coalesce(p_pricing_snapshot, '{}'::jsonb),
    trial_started_at = v_trial_start,
    trial_ends_at = v_trial_end,
    updated_by = v_user_id
  where firm_id = v_firm_id;

  perform public.log_audit_event(
    v_firm_id,
    'firm.trial_provisioned',
    'firm',
    v_firm_id,
    jsonb_build_object(
      'email', v_email,
      'subscription_plan', p_subscription_plan,
      'seat_limit', v_seats,
      'trial_ends_at', v_trial_end,
      'country', p_country,
      'team_size', p_team_size
    )
  );

  return jsonb_build_object(
    'firm_id', v_firm_id,
    'trial_started_at', v_trial_start,
    'trial_ends_at', v_trial_end,
    'already_provisioned', false
  );
end;
$$;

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
    'trial_days_remaining', v_trial_days,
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

revoke all on function public.provision_self_service_trial_workspace(
  text, text, text, text, text, text, text, text, int, text, char, jsonb, jsonb, text
) from public;
grant execute on function public.provision_self_service_trial_workspace(
  text, text, text, text, text, text, text, text, int, text, char, jsonb, jsonb, text
) to authenticated;