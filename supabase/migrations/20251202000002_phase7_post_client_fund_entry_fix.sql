-- Fix permission guard in post_client_fund_entry (deposit/disburse with permission was rejected).

create or replace function public.post_client_fund_entry(
  p_firm_id uuid,
  p_account_id uuid,
  p_entry_type public.fund_ledger_entry_type,
  p_amount numeric,
  p_description text,
  p_entry_date date default current_date,
  p_reference text default null,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_acct public.client_fund_accounts%rowtype;
  v_id uuid;
  v_delta numeric(18, 2);
begin
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount'; end if;
  if nullif(trim(p_description), '') is null then raise exception 'missing_description'; end if;

  if p_entry_type = 'deposit' then
    if not public.has_permission(p_firm_id, 'trust.deposit') then
      raise exception 'missing_trust_deposit';
    end if;
  elsif p_entry_type in ('refund', 'disbursement') then
    if not public.has_permission(p_firm_id, 'trust.disburse') then
      raise exception 'missing_trust_disburse';
    end if;
  else
    raise exception 'invalid_entry_type';
  end if;

  if not public.user_can_access_client_fund_account(p_firm_id, p_account_id) then
    raise exception 'account_access_denied';
  end if;

  select * into v_acct from public.client_fund_accounts where id = p_account_id and firm_id = p_firm_id for update;

  if p_entry_type = 'deposit' then
    v_delta := p_amount;
  else
    v_delta := -p_amount;
    if v_acct.balance + v_delta < 0 then raise exception 'insufficient_trust_balance'; end if;
  end if;

  insert into public.fund_ledger_entries (
    firm_id, client_fund_account_id, entry_type, amount, entry_date, description, reference, idempotency_key, created_by
  ) values (
    p_firm_id, p_account_id, p_entry_type, round(p_amount, 2), coalesce(p_entry_date, current_date),
    trim(p_description), p_reference, p_idempotency_key, auth.uid()
  )
  on conflict (firm_id, idempotency_key) do nothing
  returning id into v_id;

  if v_id is null and p_idempotency_key is not null then
    select id into v_id from public.fund_ledger_entries where firm_id = p_firm_id and idempotency_key = p_idempotency_key;
    return v_id;
  end if;

  update public.client_fund_accounts
  set balance = balance + v_delta, updated_at = now()
  where id = p_account_id;

  perform public.log_audit_event(p_firm_id, 'fund_ledger.posted', 'client_fund_account', p_account_id,
    jsonb_build_object('type', p_entry_type, 'amount', p_amount));
  return v_id;
end;
$$;