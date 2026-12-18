-- resolve_billing_rate: use party client when matter.client_contact_id is null, and read default_hourly_rate from resolved client.

create or replace function public.resolve_billing_rate(
  p_firm_id uuid,
  p_user_id uuid,
  p_matter_id uuid
)
returns table (rate_per_hour numeric, currency char(3))
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_client_rate numeric(18, 2);
  v_client_currency char(3);
  v_matter_currency char(3);
  v_firm_currency char(3);
  v_client uuid;
begin
  select coalesce(f.default_currency, 'PHP') into v_firm_currency from public.firms f where f.id = p_firm_id;

  select m.client_contact_id, m.billing_currency
  into v_client, v_matter_currency
  from public.matters m
  where m.id = p_matter_id and m.firm_id = p_firm_id;

  if v_client is null then
    select mp.contact_id into v_client
    from public.matter_parties mp
    where mp.firm_id = p_firm_id
      and mp.matter_id = p_matter_id
      and mp.party_role = 'client'
    order by mp.created_at asc
    limit 1;
  end if;

  if v_client is not null then
    select c.default_hourly_rate,
           public.normalize_currency_code(coalesce(c.billing_currency, v_matter_currency, v_firm_currency)::text)
    into v_client_rate, v_client_currency
    from public.contacts c
    where c.id = v_client and c.firm_id = p_firm_id;

    if v_client_rate is not null and v_client_rate > 0 then
      rate_per_hour := round(v_client_rate, 2);
      currency := v_client_currency;
      return next;
      return;
    end if;
  end if;

  return query
  select br.rate_per_hour, public.normalize_currency_code(br.currency::text)
  from public.billing_rates br
  where br.firm_id = p_firm_id
    and (
      br.matter_id = p_matter_id
      or (br.matter_id is null and br.user_id = p_user_id)
      or (br.matter_id is null and br.user_id is null)
    )
  order by
    case when br.matter_id is not null then 0 when br.user_id is not null then 1 else 2 end,
    br.effective_from desc
  limit 1;
end;
$$;

grant execute on function public.resolve_billing_rate(uuid, uuid, uuid) to authenticated;