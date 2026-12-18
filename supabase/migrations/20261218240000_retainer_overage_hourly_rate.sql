-- Hourly rate for time beyond included + rollover hours on a retainer agreement.

alter table public.retainer_agreements
  add column if not exists overage_hourly_rate numeric(18, 2)
  check (overage_hourly_rate is null or overage_hourly_rate >= 0);

comment on column public.retainer_agreements.overage_hourly_rate is
  'Billable hourly rate when monthly included and rollover hours are exhausted; draft billing may also use the matter client rate if null.';

create or replace function public.create_retainer_agreement(
  p_firm_id uuid,
  p_matter_id uuid,
  p_title text,
  p_included_hours numeric,
  p_fee_amount numeric default null,
  p_start_date date default current_date,
  p_end_date date default null,
  p_rollover_hours numeric default 0,
  p_rollover_months int default 0,
  p_overage_hourly_rate numeric default null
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
    rollover_hours, opening_rollover_hours, rollover_months, overage_hourly_rate,
    start_date, end_date, created_by
  ) values (
    p_firm_id, p_matter_id, trim(p_title), coalesce(v_currency, 'PHP'), p_fee_amount, p_included_hours,
    coalesce(p_rollover_hours, 0), coalesce(p_rollover_hours, 0),
    least(greatest(coalesce(p_rollover_months, 0), 0), 36),
    case when p_overage_hourly_rate is not null and p_overage_hourly_rate > 0
      then round(p_overage_hourly_rate, 2) else null end,
    coalesce(p_start_date, current_date), p_end_date, auth.uid()
  ) returning id into v_id;

  perform public.retainer_backfill_usage(v_id);
  perform public.log_audit_event(p_firm_id, 'retainer.created', 'retainer_agreement', v_id, '{}'::jsonb);
  return v_id;
end;
$$;

create or replace function public.update_retainer_agreement(
  p_firm_id uuid,
  p_retainer_id uuid,
  p_title text,
  p_included_hours numeric,
  p_fee_amount numeric,
  p_rollover_months int,
  p_end_date date default null,
  p_overage_hourly_rate numeric default null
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
      overage_hourly_rate = case
        when p_overage_hourly_rate is not null and p_overage_hourly_rate > 0 then round(p_overage_hourly_rate, 2)
        else null
      end,
      updated_at = now()
  where id = p_retainer_id and firm_id = p_firm_id;

  perform public.log_audit_event(p_firm_id, 'retainer.updated', 'retainer_agreement', p_retainer_id, '{}'::jsonb);
end;
$$;

grant execute on function public.create_retainer_agreement(uuid, uuid, text, numeric, numeric, date, date, numeric, int, numeric) to authenticated;
grant execute on function public.update_retainer_agreement(uuid, uuid, text, numeric, numeric, int, date, numeric) to authenticated;