-- When the firm confirms the client paid the billing statement, issue the formal invoice (receipt) in the same step.

drop function if exists public.mark_billing_statement_paid(uuid, uuid);

create or replace function public.mark_billing_statement_paid(
  p_firm_id uuid,
  p_invoice_id uuid,
  p_auto_issue_invoice boolean default true,
  p_notify_client boolean default true,
  p_recipient_contact_ids uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_issue jsonb := '{}'::jsonb;
begin
  if not public.has_permission(p_firm_id, 'billing.record_payment')
     and not public.has_permission(p_firm_id, 'billing.issue') then
    raise exception 'missing_permission';
  end if;
  if not public.user_can_access_invoice(p_firm_id, p_invoice_id) then raise exception 'invoice_access_denied'; end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id for update;
  if not found then raise exception 'invoice_not_found'; end if;
  if v_inv.status <> 'pending_payment' then raise exception 'billing_statement_not_pending_payment'; end if;
  if v_inv.billing_statement_number is null then raise exception 'billing_statement_not_issued'; end if;

  update public.invoices
  set status = 'statement_paid',
      amount_paid = total,
      statement_paid_at = now(),
      statement_paid_by = auth.uid(),
      updated_at = now()
  where id = p_invoice_id;

  perform public.log_audit_event(p_firm_id, 'billing_statement.marked_paid', 'invoice', p_invoice_id, '{}'::jsonb);

  if coalesce(p_auto_issue_invoice, true) and v_inv.invoice_number is null then
    v_issue := public.issue_invoice(
      p_firm_id,
      p_invoice_id,
      null,
      coalesce(p_notify_client, true),
      p_recipient_contact_ids
    );
  elsif v_inv.invoice_number is not null then
    v_issue := jsonb_build_object('invoice_number', v_inv.invoice_number, 'already_issued', true);
  end if;

  return jsonb_build_object(
    'status', 'statement_paid',
    'billing_statement_number', v_inv.billing_statement_number,
    'invoice', v_issue
  );
end;
$$;

grant execute on function public.mark_billing_statement_paid(uuid, uuid, boolean, boolean, uuid[]) to authenticated;