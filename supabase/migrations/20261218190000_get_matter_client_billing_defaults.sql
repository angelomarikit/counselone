-- Authoritative matter → client billing defaults for draft billing (matches contacts.default_hourly_rate).

create or replace function public.get_matter_client_billing_defaults(
  p_firm_id uuid,
  p_matter_id uuid
)
returns table (
  client_contact_id uuid,
  default_hourly_rate numeric,
  billing_currency char(3),
  matter_billing_currency char(3)
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_client uuid;
  v_matter_currency char(3);
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.has_active_firm_membership(p_firm_id) then raise exception 'not_a_member'; end if;
  if not public.user_can_access_matter(p_firm_id, p_matter_id) then raise exception 'matter_access_denied'; end if;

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

  if v_client is null then
    return query
    select null::uuid, null::numeric, null::char(3), v_matter_currency;
    return;
  end if;

  return query
  select
    v_client,
    coalesce(
      (
        select case
          when c0.default_hourly_rate is not null and c0.default_hourly_rate > 0
          then round(c0.default_hourly_rate, 2)
          else null
        end
        from public.contacts c0
        where c0.id = v_client and c0.firm_id = p_firm_id
      ),
      (
        select round(c1.default_hourly_rate, 2)
        from public.matter_parties mp
        join public.contacts c1 on c1.id = mp.contact_id and c1.firm_id = p_firm_id
        where mp.firm_id = p_firm_id
          and mp.matter_id = p_matter_id
          and mp.party_role = 'client'
          and c1.default_hourly_rate is not null
          and c1.default_hourly_rate > 0
        order by mp.created_at asc
        limit 1
      )
    ),
    public.normalize_currency_code(
      coalesce(
        (select c0.billing_currency from public.contacts c0 where c0.id = v_client and c0.firm_id = p_firm_id),
        v_matter_currency
      )::text
    )::char(3),
    v_matter_currency;
end;
$$;

grant execute on function public.get_matter_client_billing_defaults(uuid, uuid) to authenticated;