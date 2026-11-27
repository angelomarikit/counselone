-- Platform Ops — firm subscription profiles + operator RPCs

create type public.firm_account_type as enum ('partner', 'standard', 'trial', 'suspended_billing');
create type public.firm_billing_status as enum ('none', 'payment_pending', 'active', 'past_due');

create table public.firm_subscription_profiles (
  firm_id uuid primary key references public.firms (id) on delete cascade,
  account_type public.firm_account_type not null default 'partner',
  seat_limit int not null default 10 check (seat_limit > 0 and seat_limit <= 500),
  monthly_amount_php numeric(12, 2) not null default 3499,
  billing_status public.firm_billing_status not null default 'none',
  xendit_customer_id text,
  operator_notes text,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);

create trigger firm_subscription_profiles_set_updated_at
before update on public.firm_subscription_profiles
for each row execute function public.set_updated_at();

insert into public.firm_subscription_profiles (firm_id, account_type, seat_limit, monthly_amount_php, billing_status)
select f.id, 'partner', 10, 3499, 'none'
from public.firms f
where not exists (
  select 1 from public.firm_subscription_profiles p where p.firm_id = f.id
);

create or replace function public.trg_firms_create_subscription_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.firm_subscription_profiles (firm_id)
  values (new.id)
  on conflict (firm_id) do nothing;
  return new;
end;
$$;

create trigger firms_after_insert_subscription_profile
after insert on public.firms
for each row execute function public.trg_firms_create_subscription_profile();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.firm_subscription_profiles enable row level security;

create policy firm_subscription_profiles_select on public.firm_subscription_profiles
  for select to authenticated
  using (
    public.is_profile_active()
    and (
      public.has_active_firm_membership(firm_id)
      and public.has_permission(firm_id, 'settings.read')
      or public.is_platform_admin()
    )
  );

-- ---------------------------------------------------------------------------
-- Firm-facing read
-- ---------------------------------------------------------------------------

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

  return jsonb_build_object(
    'account_type', v_row.account_type,
    'seat_limit', v_row.seat_limit,
    'monthly_amount_php', v_row.monthly_amount_php,
    'billing_status', v_row.billing_status,
    'active_member_count', v_active
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Platform operator RPCs
-- ---------------------------------------------------------------------------

create or replace function public.platform_list_firms(
  p_search text default null,
  p_limit int default 50,
  p_offset int default 0
)
returns table (
  firm_id uuid,
  name text,
  slug text,
  status public.firm_status,
  default_currency char(3),
  timezone text,
  account_type public.firm_account_type,
  seat_limit int,
  monthly_amount_php numeric,
  billing_status public.firm_billing_status,
  active_member_count bigint,
  created_at timestamptz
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
    f.id,
    f.name,
    f.slug,
    f.status,
    f.default_currency,
    f.timezone,
    coalesce(p.account_type, 'partner'::public.firm_account_type),
    coalesce(p.seat_limit, 10),
    coalesce(p.monthly_amount_php, 3499),
    coalesce(p.billing_status, 'none'::public.firm_billing_status),
    (
      select count(*) from public.firm_memberships fm
      where fm.firm_id = f.id and fm.status = 'active'
    ) as active_member_count,
    f.created_at
  from public.firms f
  left join public.firm_subscription_profiles p on p.firm_id = f.id
  where p_search is null
    or trim(p_search) = ''
    or f.name ilike '%' || trim(p_search) || '%'
    or f.slug ilike '%' || trim(p_search) || '%'
  order by f.created_at desc
  limit greatest(least(coalesce(p_limit, 50), 100), 1)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.platform_get_firm(p_firm_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_firm public.firms%rowtype;
  v_sub public.firm_subscription_profiles%rowtype;
  v_active int;
  v_invited int;
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;

  select * into v_firm from public.firms where id = p_firm_id;
  if not found then raise exception 'firm_not_found'; end if;

  select * into v_sub from public.firm_subscription_profiles where firm_id = p_firm_id;
  if not found then
    insert into public.firm_subscription_profiles (firm_id) values (p_firm_id)
    returning * into v_sub;
  end if;

  select count(*)::int into v_active
  from public.firm_memberships fm where fm.firm_id = p_firm_id and fm.status = 'active';

  select count(*)::int into v_invited
  from public.firm_memberships fm where fm.firm_id = p_firm_id and fm.status = 'invited';

  return jsonb_build_object(
    'firm', jsonb_build_object(
      'id', v_firm.id,
      'name', v_firm.name,
      'slug', v_firm.slug,
      'status', v_firm.status,
      'legal_name', v_firm.legal_name,
      'default_currency', v_firm.default_currency,
      'timezone', v_firm.timezone,
      'created_at', v_firm.created_at
    ),
    'subscription', jsonb_build_object(
      'account_type', v_sub.account_type,
      'seat_limit', v_sub.seat_limit,
      'monthly_amount_php', v_sub.monthly_amount_php,
      'billing_status', v_sub.billing_status,
      'xendit_customer_id', v_sub.xendit_customer_id,
      'operator_notes', v_sub.operator_notes,
      'updated_at', v_sub.updated_at
    ),
    'counts', jsonb_build_object(
      'active_members', v_active,
      'invited_members', v_invited
    )
  );
end;
$$;

create or replace function public.platform_upsert_firm_subscription(
  p_firm_id uuid,
  p_account_type public.firm_account_type default null,
  p_seat_limit int default null,
  p_monthly_amount_php numeric default null,
  p_billing_status public.firm_billing_status default null,
  p_xendit_customer_id text default null,
  p_operator_notes text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_exists boolean;
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;
  if not exists (select 1 from public.firms where id = p_firm_id) then
    raise exception 'firm_not_found';
  end if;

  select true into v_exists from public.firm_subscription_profiles where firm_id = p_firm_id;

  if not coalesce(v_exists, false) then
    insert into public.firm_subscription_profiles (firm_id) values (p_firm_id);
  end if;

  update public.firm_subscription_profiles
  set
    account_type = coalesce(p_account_type, account_type),
    seat_limit = coalesce(p_seat_limit, seat_limit),
    monthly_amount_php = coalesce(p_monthly_amount_php, monthly_amount_php),
    billing_status = coalesce(p_billing_status, billing_status),
    xendit_customer_id = coalesce(nullif(trim(p_xendit_customer_id), ''), xendit_customer_id),
    operator_notes = case when p_operator_notes is not null then nullif(trim(p_operator_notes), '') else operator_notes end,
    updated_by = auth.uid()
  where firm_id = p_firm_id;

  perform public.log_audit_event(
    p_firm_id,
    'platform.subscription_updated',
    'firm_subscription_profile',
    p_firm_id,
    jsonb_build_object(
      'account_type', p_account_type,
      'seat_limit', p_seat_limit,
      'billing_status', p_billing_status
    )
  );
end;
$$;

grant select on public.firm_subscription_profiles to authenticated;
grant execute on function public.get_firm_subscription(uuid) to authenticated;
grant execute on function public.platform_list_firms(text, int, int) to authenticated;
grant execute on function public.platform_get_firm(uuid) to authenticated;
grant execute on function public.platform_upsert_firm_subscription(
  uuid,
  public.firm_account_type,
  int,
  numeric,
  public.firm_billing_status,
  text,
  text
) to authenticated;