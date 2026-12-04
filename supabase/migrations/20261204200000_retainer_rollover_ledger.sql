-- Retainer rollover ledger: per-agreement rollover months, automatic time tracking,
-- monthly current / rollover-in / expiring balances.

-- ---------------------------------------------------------------------------
-- 1. Any active firm member may view, create and manage retainers
-- ---------------------------------------------------------------------------
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.code <> 'platform_admin'
  and p.code in ('retainer.read', 'retainer.create', 'retainer.manage')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 2. Opening rollover (hours carried in when the agreement starts)
-- ---------------------------------------------------------------------------
alter table public.retainer_agreements
  add column if not exists opening_rollover_hours numeric(18, 4) not null default 0;

update public.retainer_agreements
set opening_rollover_hours = rollover_hours
where opening_rollover_hours = 0 and rollover_hours > 0;

-- ---------------------------------------------------------------------------
-- 3. Ledger engine (FIFO lots: each month's included hours roll over N months)
-- ---------------------------------------------------------------------------
create or replace function public.retainer_ledger_core(p_retainer_id uuid, p_through date)
returns table (
  period_month date,
  included_hours numeric,
  rollover_in_hours numeric,
  hours_used numeric,
  used_from_rollover numeric,
  used_from_current numeric,
  overage_hours numeric,
  remaining_hours numeric,
  rollover_out_hours numeric,
  expiring_hours numeric,
  expiring_next_month_hours numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_ret public.retainer_agreements%rowtype;
  v_n int;
  v_start date;
  v_last date;
  v_m date;
  l_mon date[] := '{}';
  l_exp date[] := '{}';
  l_rem numeric[] := '{}';
  i int;
  v_left numeric;
  v_take numeric;
  v_in numeric;
  v_cur numeric;
  v_roll numeric;
  v_used numeric;
  v_rem numeric;
  v_expiring numeric;
  v_out numeric;
  v_next numeric;
  v_count int := 0;
begin
  select * into v_ret from public.retainer_agreements where id = p_retainer_id;
  if not found then
    return;
  end if;

  v_n := greatest(coalesce(v_ret.rollover_months, 0), 0);
  v_start := date_trunc('month', v_ret.start_date)::date;
  v_last := date_trunc('month', least(coalesce(v_ret.end_date, p_through), p_through))::date;
  if v_last < v_start then v_last := v_start; end if;

  if coalesce(v_ret.opening_rollover_hours, 0) > 0 then
    l_mon := array_append(l_mon, (v_start - interval '1 month')::date);
    l_exp := array_append(l_exp, (v_start - interval '1 month' + make_interval(months => greatest(v_n, 1)))::date);
    l_rem := array_append(l_rem, v_ret.opening_rollover_hours);
  end if;

  v_m := v_start;
  while v_m <= v_last and v_count < 240 loop
    v_count := v_count + 1;

    v_in := coalesce((select sum(x) from unnest(l_rem) as x), 0);

    l_mon := array_append(l_mon, v_m);
    l_exp := array_append(l_exp, (v_m + make_interval(months => v_n))::date);
    l_rem := array_append(l_rem, v_ret.included_hours);

    select coalesce(sum(ru.hours), 0) into v_used
    from public.retainer_usage ru
    join public.time_entries te on te.id = ru.time_entry_id
    where ru.retainer_agreement_id = p_retainer_id
      and case
        when v_m = v_start then date_trunc('month', te.entry_date)::date <= v_m
        else date_trunc('month', te.entry_date)::date = v_m
      end;

    v_left := v_used;
    v_cur := 0;
    v_roll := 0;
    for i in 1 .. coalesce(array_length(l_rem, 1), 0) loop
      exit when v_left <= 0;
      v_take := least(l_rem[i], v_left);
      if v_take > 0 then
        l_rem[i] := l_rem[i] - v_take;
        v_left := v_left - v_take;
        if l_mon[i] < v_m then v_roll := v_roll + v_take; else v_cur := v_cur + v_take; end if;
      end if;
    end loop;

    v_rem := coalesce((select sum(x) from unnest(l_rem) as x), 0);

    v_expiring := 0;
    for i in 1 .. coalesce(array_length(l_rem, 1), 0) loop
      if l_exp[i] <= v_m and l_rem[i] > 0 then
        v_expiring := v_expiring + l_rem[i];
        l_rem[i] := 0;
      end if;
    end loop;

    v_out := coalesce((select sum(x) from unnest(l_rem) as x), 0);

    v_next := 0;
    for i in 1 .. coalesce(array_length(l_rem, 1), 0) loop
      if l_exp[i] = (v_m + interval '1 month')::date then
        v_next := v_next + l_rem[i];
      end if;
    end loop;

    period_month := v_m;
    included_hours := v_ret.included_hours;
    rollover_in_hours := v_in;
    hours_used := v_used;
    used_from_rollover := v_roll;
    used_from_current := v_cur;
    overage_hours := v_left;
    remaining_hours := v_rem;
    rollover_out_hours := v_out;
    expiring_hours := v_expiring;
    expiring_next_month_hours := v_next;
    return next;

    v_m := (v_m + interval '1 month')::date;
  end loop;
end;
$$;

revoke all on function public.retainer_ledger_core(uuid, date) from public;
grant execute on function public.retainer_ledger_core(uuid, date) to service_role;

-- Per-month ledger for one agreement
create or replace function public.get_retainer_ledger(
  p_firm_id uuid,
  p_retainer_id uuid,
  p_through date default current_date
)
returns table (
  period_month date,
  included_hours numeric,
  rollover_in_hours numeric,
  hours_used numeric,
  used_from_rollover numeric,
  used_from_current numeric,
  overage_hours numeric,
  remaining_hours numeric,
  rollover_out_hours numeric,
  expiring_hours numeric,
  expiring_next_month_hours numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  if not public.has_permission(p_firm_id, 'retainer.read') then
    raise exception 'missing_permission';
  end if;
  if not public.user_can_access_retainer(p_firm_id, p_retainer_id) then
    raise exception 'retainer_access_denied';
  end if;
  return query
    select * from public.retainer_ledger_core(p_retainer_id, coalesce(p_through, current_date))
    order by 1;
end;
$$;

grant execute on function public.get_retainer_ledger(uuid, uuid, date) to authenticated;

-- Current-month balance for every retainer in the firm
create or replace function public.get_retainer_current_balances(p_firm_id uuid)
returns table (
  retainer_id uuid,
  period_month date,
  included_hours numeric,
  rollover_in_hours numeric,
  hours_used numeric,
  remaining_hours numeric,
  overage_hours numeric,
  rollover_out_hours numeric,
  expiring_hours numeric,
  expiring_next_month_hours numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  if not public.has_permission(p_firm_id, 'retainer.read') then
    raise exception 'missing_permission';
  end if;
  return query
    select
      r.id,
      c.period_month,
      c.included_hours,
      c.rollover_in_hours,
      c.hours_used,
      c.remaining_hours,
      c.overage_hours,
      c.rollover_out_hours,
      c.expiring_hours,
      c.expiring_next_month_hours
    from public.retainer_agreements r
    cross join lateral (
      select l.*
      from public.retainer_ledger_core(r.id, current_date) l
      order by l.period_month desc
      limit 1
    ) c
    where r.firm_id = p_firm_id
      and public.user_can_access_retainer(p_firm_id, r.id);
end;
$$;

grant execute on function public.get_retainer_current_balances(uuid) to authenticated;

-- Summary for the current month (kept for the existing UI contract)
create or replace function public.get_retainer_period_summary(p_firm_id uuid, p_retainer_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_ret public.retainer_agreements%rowtype;
  v_row record;
begin
  if not public.has_permission(p_firm_id, 'retainer.read') then
    raise exception 'missing_permission';
  end if;
  if not public.user_can_access_retainer(p_firm_id, p_retainer_id) then
    raise exception 'retainer_access_denied';
  end if;
  select * into v_ret from public.retainer_agreements where id = p_retainer_id and firm_id = p_firm_id;
  if not found then
    raise exception 'not_found';
  end if;

  select * into v_row
  from public.retainer_ledger_core(p_retainer_id, current_date) l
  order by l.period_month desc
  limit 1;

  return jsonb_build_object(
    'retainer_id', p_retainer_id,
    'period_month', v_row.period_month,
    'included_hours', v_row.included_hours,
    'rollover_in_hours', v_row.rollover_in_hours,
    'hours_used', v_row.hours_used,
    'used_from_rollover', v_row.used_from_rollover,
    'used_from_current', v_row.used_from_current,
    'overage_hours', v_row.overage_hours,
    'remaining_hours', v_row.remaining_hours,
    'rollover_out_hours', v_row.rollover_out_hours,
    'expiring_rollover_hours', v_row.expiring_hours,
    'expiring_next_month_hours', v_row.expiring_next_month_hours,
    'rollover_months', v_ret.rollover_months
  );
end;
$$;

grant execute on function public.get_retainer_period_summary(uuid, uuid) to authenticated;

-- The old stored-balance advance is replaced by the live ledger above.
create or replace function public.advance_retainer_periods(p_as_of date default current_date)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'as_of', p_as_of,
    'period_month', date_trunc('month', p_as_of)::date,
    'retainers_advanced', 0,
    'note', 'live ledger — no stored advance required'
  );
$$;

grant execute on function public.advance_retainer_periods(date) to service_role;

-- ---------------------------------------------------------------------------
-- 4. Automatic time tracking against the retainer
-- ---------------------------------------------------------------------------
create or replace function public.recalc_retainer_hours_used(p_retainer_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.retainer_agreements r
  set hours_used = coalesce((
        select sum(u.hours) from public.retainer_usage u where u.retainer_agreement_id = r.id
      ), 0),
      updated_at = now()
  where r.id = p_retainer_id;
$$;

create or replace function public.sync_time_entry_retainer_usage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_ret uuid;
  v_ret public.retainer_agreements%rowtype;
begin
  select u.retainer_agreement_id into v_old_ret
  from public.retainer_usage u where u.time_entry_id = new.id;

  select * into v_ret
  from public.retainer_agreements r
  where r.matter_id = new.matter_id
    and r.firm_id = new.firm_id
    and r.status = 'active'
    and r.start_date <= new.entry_date
    and (r.end_date is null or r.end_date >= new.entry_date)
  order by r.start_date desc
  limit 1;

  if new.billable and v_ret.id is not null then
    insert into public.retainer_usage (firm_id, retainer_agreement_id, time_entry_id, hours)
    values (new.firm_id, v_ret.id, new.id, round(new.duration_minutes::numeric / 60, 4))
    on conflict (time_entry_id) do update
      set retainer_agreement_id = excluded.retainer_agreement_id,
          hours = excluded.hours;
    perform public.recalc_retainer_hours_used(v_ret.id);
  else
    delete from public.retainer_usage where time_entry_id = new.id;
  end if;

  if v_old_ret is not null and v_old_ret is distinct from v_ret.id then
    perform public.recalc_retainer_hours_used(v_old_ret);
  end if;
  return new;
end;
$$;

create or replace function public.release_time_entry_retainer_usage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_ret uuid;
begin
  select u.retainer_agreement_id into v_old_ret
  from public.retainer_usage u where u.time_entry_id = old.id;
  delete from public.retainer_usage where time_entry_id = old.id;
  if v_old_ret is not null then
    perform public.recalc_retainer_hours_used(v_old_ret);
  end if;
  return old;
end;
$$;

drop trigger if exists time_entries_sync_retainer_usage on public.time_entries;
create trigger time_entries_sync_retainer_usage
after insert or update of matter_id, entry_date, duration_minutes, billable on public.time_entries
for each row execute function public.sync_time_entry_retainer_usage();

drop trigger if exists time_entries_release_retainer_usage on public.time_entries;
create trigger time_entries_release_retainer_usage
before delete on public.time_entries
for each row execute function public.release_time_entry_retainer_usage();

create or replace function public.retainer_backfill_usage(p_retainer_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.retainer_usage (firm_id, retainer_agreement_id, time_entry_id, hours)
  select te.firm_id, r.id, te.id, round(te.duration_minutes::numeric / 60, 4)
  from public.retainer_agreements r
  join public.time_entries te on te.matter_id = r.matter_id and te.firm_id = r.firm_id
  where r.id = p_retainer_id
    and te.billable
    and te.entry_date >= r.start_date
    and (r.end_date is null or te.entry_date <= r.end_date)
  on conflict (time_entry_id) do nothing;
  perform public.recalc_retainer_hours_used(p_retainer_id);
end;
$$;

do $$
declare
  v_id uuid;
begin
  for v_id in select id from public.retainer_agreements where status = 'active' loop
    perform public.retainer_backfill_usage(v_id);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Create / update agreements
-- ---------------------------------------------------------------------------
create or replace function public.create_retainer_agreement(
  p_firm_id uuid,
  p_matter_id uuid,
  p_title text,
  p_included_hours numeric,
  p_fee_amount numeric default null,
  p_start_date date default current_date,
  p_end_date date default null,
  p_rollover_hours numeric default 0,
  p_rollover_months int default 0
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

  select coalesce(m.billing_currency, f.default_currency, 'PHP') into v_currency
  from public.matters m
  join public.firms f on f.id = m.firm_id
  where m.id = p_matter_id and m.firm_id = p_firm_id;

  insert into public.retainer_agreements (
    firm_id, matter_id, title, currency, fee_amount, included_hours,
    rollover_hours, opening_rollover_hours, rollover_months,
    start_date, end_date, created_by
  ) values (
    p_firm_id, p_matter_id, trim(p_title), coalesce(v_currency, 'PHP'), p_fee_amount, p_included_hours,
    coalesce(p_rollover_hours, 0), coalesce(p_rollover_hours, 0),
    least(greatest(coalesce(p_rollover_months, 0), 0), 36),
    coalesce(p_start_date, current_date), p_end_date, auth.uid()
  ) returning id into v_id;

  perform public.retainer_backfill_usage(v_id);
  perform public.log_audit_event(p_firm_id, 'retainer.created', 'retainer_agreement', v_id, '{}'::jsonb);
  return v_id;
end;
$$;

grant execute on function public.create_retainer_agreement(uuid, uuid, text, numeric, numeric, date, date, numeric, int) to authenticated;

create or replace function public.update_retainer_agreement(
  p_firm_id uuid,
  p_retainer_id uuid,
  p_title text,
  p_included_hours numeric,
  p_fee_amount numeric,
  p_rollover_months int,
  p_end_date date default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_permission(p_firm_id, 'retainer.manage') then raise exception 'missing_retainer_manage'; end if;
  if not public.user_can_access_retainer(p_firm_id, p_retainer_id) then raise exception 'retainer_access_denied'; end if;
  if p_included_hours is null or p_included_hours <= 0 then raise exception 'invalid_hours'; end if;

  update public.retainer_agreements
  set title = coalesce(nullif(trim(p_title), ''), title),
      included_hours = p_included_hours,
      fee_amount = p_fee_amount,
      rollover_months = least(greatest(coalesce(p_rollover_months, 0), 0), 36),
      end_date = p_end_date,
      updated_at = now()
  where id = p_retainer_id and firm_id = p_firm_id;

  perform public.log_audit_event(p_firm_id, 'retainer.updated', 'retainer_agreement', p_retainer_id, '{}'::jsonb);
end;
$$;

grant execute on function public.update_retainer_agreement(uuid, uuid, text, numeric, numeric, int, date) to authenticated;
