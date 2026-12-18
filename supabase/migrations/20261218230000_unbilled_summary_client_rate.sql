-- Unbilled time totals use client standard hourly rate (same order as draft billing).

create or replace function public.get_firm_unbilled_billing_summary(p_firm_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_time_cnt int;
  v_exp_cnt int;
  v_time_amt numeric;
  v_exp_amt numeric;
begin
  if not public.has_permission(p_firm_id, 'billing.read') then
    raise exception 'missing_permission';
  end if;

  with matter_rates as (
    select distinct t.matter_id
    from public.time_entries t
    where t.firm_id = p_firm_id and t.billable and t.invoice_line_id is null
  ),
  rates as (
    select
      mr.matter_id,
      (select g.default_hourly_rate
       from public.get_matter_client_billing_defaults(p_firm_id, mr.matter_id) g
       limit 1) as client_rate
    from matter_rates mr
  )
  select
    count(*)::int,
    coalesce(sum(
      round(
        (t.duration_minutes::numeric / 60) * coalesce(
          nullif(r.client_rate, 0),
          nullif(t.rate_per_hour, 0),
          case
            when t.amount is not null and t.amount > 0 and t.duration_minutes > 0
            then t.amount / (t.duration_minutes::numeric / 60)
            else 0
          end
        ),
        2
      )
    ), 0)
  into v_time_cnt, v_time_amt
  from public.time_entries t
  left join rates r on r.matter_id = t.matter_id
  where t.firm_id = p_firm_id and t.billable and t.invoice_line_id is null;

  select count(*)::int, coalesce(sum(amount), 0)
  into v_exp_cnt, v_exp_amt
  from public.expenses e
  where e.firm_id = p_firm_id and e.billable and e.status = 'approved' and e.invoice_line_id is null;

  return jsonb_build_object(
    'unbilled_time_count', v_time_cnt,
    'unbilled_time_amount', v_time_amt,
    'unbilled_expense_count', v_exp_cnt,
    'unbilled_expense_amount', v_exp_amt
  );
end;
$$;

create or replace function public.get_firm_unbilled_by_matter(p_firm_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_rows jsonb;
begin
  if not public.has_permission(p_firm_id, 'billing.read') then raise exception 'missing_permission'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'matter_id', matter_id,
    'matter', matter_label,
    'time_count', time_count,
    'time_amount', time_amount,
    'expense_count', expense_count,
    'expense_amount', expense_amount
  ) order by (time_amount + expense_amount) desc), '[]'::jsonb)
  into v_rows
  from (
    select
      m.id as matter_id,
      m.reference_number || ' · ' || m.title as matter_label,
      (select count(*)::int from public.time_entries t where t.matter_id = m.id and t.firm_id = p_firm_id and t.billable and t.invoice_line_id is null) as time_count,
      (
        select coalesce(sum(
          round(
            (t.duration_minutes::numeric / 60) * coalesce(
              nullif((select g.default_hourly_rate from public.get_matter_client_billing_defaults(p_firm_id, m.id) g limit 1), 0),
              nullif(t.rate_per_hour, 0),
              case
                when t.amount is not null and t.amount > 0 and t.duration_minutes > 0
                then t.amount / (t.duration_minutes::numeric / 60)
                else 0
              end
            ),
            2
          )
        ), 0)
        from public.time_entries t
        where t.matter_id = m.id and t.firm_id = p_firm_id and t.billable and t.invoice_line_id is null
      ) as time_amount,
      (select count(*)::int from public.expenses e where e.matter_id = m.id and e.firm_id = p_firm_id and e.billable and e.status = 'approved' and e.invoice_line_id is null) as expense_count,
      (select coalesce(sum(e.amount), 0) from public.expenses e where e.matter_id = m.id and e.firm_id = p_firm_id and e.billable and e.status = 'approved' and e.invoice_line_id is null) as expense_amount
    from public.matters m
    where m.firm_id = p_firm_id
  ) x
  where time_count > 0 or expense_count > 0;

  return jsonb_build_object('rows', coalesce(v_rows, '[]'::jsonb));
end;
$$;