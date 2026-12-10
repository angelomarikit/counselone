-- Pending billing rows missing billing_statement_number (e.g. old pending-issue path).

create or replace function public.ensure_billing_statement_number(p_firm_id uuid, p_invoice_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_bs text;
begin
  if not public.has_active_firm_membership(p_firm_id) then raise exception 'not_a_member'; end if;
  if not public.has_permission(p_firm_id, 'billing.issue') then raise exception 'missing_permission'; end if;
  if not public.user_can_access_invoice(p_firm_id, p_invoice_id) then raise exception 'invoice_access_denied'; end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id for update;
  if not found then raise exception 'invoice_not_found'; end if;

  if v_inv.billing_statement_number is not null then
    return jsonb_build_object('billing_statement_number', v_inv.billing_statement_number, 'status', v_inv.status);
  end if;

  if v_inv.invoice_number is not null and coalesce(v_inv.amount_paid, 0) <= 0 then
    return public.retrofit_legacy_billing_statement(p_firm_id, p_invoice_id);
  end if;

  if v_inv.status = 'draft' then
    raise exception 'billing_statement_not_draft';
  end if;

  if v_inv.status not in ('pending_payment', 'pending') then
    raise exception 'billing_statement_cannot_assign';
  end if;

  v_bs := public.next_billing_statement_number(p_firm_id);

  update public.invoices
  set billing_statement_number = v_bs,
      billing_statement_issued_at = coalesce(v_inv.billing_statement_issued_at, current_date),
      updated_at = now()
  where id = p_invoice_id;

  perform public.log_audit_event(
    p_firm_id,
    'billing_statement.number_assigned',
    'invoice',
    p_invoice_id,
    jsonb_build_object('billing_statement_number', v_bs)
  );

  return jsonb_build_object('billing_statement_number', v_bs, 'status', v_inv.status);
end;
$$;

grant execute on function public.ensure_billing_statement_number(uuid, uuid) to authenticated;