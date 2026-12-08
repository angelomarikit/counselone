-- Retainer balance report: use retainer.read (not trust.read), active agreements, matter access.

create or replace function public.get_firm_retainer_balance_report(p_firm_id uuid, p_currency char(3) default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_currency char(3);
  v_rows jsonb;
begin
  if not public.has_permission(p_firm_id, 'retainer.read') then
    raise exception 'missing_permission';
  end if;

  select coalesce(nullif(upper(trim(p_currency)), ''), default_currency) into v_currency from public.firms where id = p_firm_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'title', r.title,
    'matter', coalesce(m.reference_number, '—'),
    'status', r.status::text,
    'fee_amount', r.fee_amount,
    'hours_remaining', greatest(coalesce(l.remaining_hours, r.included_hours), 0),
    'hours_used', coalesce(l.hours_used, r.hours_used)
  ) order by r.title), '[]'::jsonb)
  into v_rows
  from public.retainer_agreements r
  join public.matters m on m.id = r.matter_id
  left join lateral (
  select remaining_hours, hours_used
  from public.retainer_ledger_core(r.id, current_date)
  order by period_month desc
  limit 1
  ) l on true
  where r.firm_id = p_firm_id
    and r.currency = v_currency
    and r.status = 'active'
    and public.user_can_access_retainer(p_firm_id, r.id);

  return jsonb_build_object('currency', v_currency, 'rows', v_rows);
end;
$$;