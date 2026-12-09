-- Legacy rows: invoice_number set without billing_statement_number (pre–BS workflow).
-- Converts unpaid direct invoices into proper billing statements (BS-…) for the Billing module.

create or replace function public.retrofit_legacy_billing_statement(
  p_firm_id uuid,
  p_invoice_id uuid
)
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
    raise exception 'billing_statement_already_issued';
  end if;
  if v_inv.invoice_number is null then
    raise exception 'invoice_not_legacy_direct_issue';
  end if;
  if coalesce(v_inv.amount_paid, 0) > 0 then
    raise exception 'legacy_invoice_has_payments';
  end if;

  v_bs := public.next_billing_statement_number(p_firm_id);

  update public.invoices
  set billing_statement_number = v_bs,
      billing_statement_issued_at = coalesce(v_inv.issue_date, current_date),
      invoice_number = null,
      issue_date = null,
      status = 'pending_payment'::public.invoice_status,
      updated_at = now()
  where id = p_invoice_id;

  perform public.log_audit_event(
    p_firm_id,
    'billing_statement.retrofitted',
    'invoice',
    p_invoice_id,
    jsonb_build_object(
      'billing_statement_number', v_bs,
      'previous_invoice_number', v_inv.invoice_number
    )
  );

  return jsonb_build_object('billing_statement_number', v_bs, 'status', 'pending_payment');
end;
$$;

grant execute on function public.retrofit_legacy_billing_statement(uuid, uuid) to authenticated;