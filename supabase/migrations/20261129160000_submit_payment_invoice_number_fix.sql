-- Firm payment submit must allocate invoice numbers without platform-admin session.

create or replace function public.platform_allocate_invoice_number()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year text := to_char(now(), 'YYYY');
  v_seq int;
begin
  select count(*)::int + 1 into v_seq
  from public.platform_subscription_invoices
  where extract(year from created_at) = extract(year from now());
  return 'CO-' || v_year || '-' || lpad(v_seq::text, 4, '0');
end;
$$;

revoke all on function public.platform_allocate_invoice_number() from public;
revoke all on function public.platform_allocate_invoice_number() from anon;

create or replace function public.submit_firm_subscription_payment(
  p_firm_id uuid,
  p_plan_id text,
  p_plan_name text,
  p_billing_cycle text,
  p_payment_method_id uuid,
  p_sender_name text,
  p_transaction_ref text,
  p_expected_amount_php numeric,
  p_submitted_amount_php numeric,
  p_paid_on date default current_date,
  p_remarks text default null,
  p_proof_file_name text default null,
  p_proof_storage_path text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ref text;
  v_method_name text;
  v_sub_id uuid;
  v_pending int;
  v_invoice_id uuid;
  v_inv_num text;
  v_due date := current_date + 14;
  v_period text;
  v_billing_email text;
begin
  if not public.has_active_firm_membership(p_firm_id) then
    raise exception 'not_a_member';
  end if;
  if not public.has_permission(p_firm_id, 'settings.update') then
    raise exception 'missing_permission';
  end if;

  select m.name into v_method_name
  from public.platform_payment_methods m
  where m.id = p_payment_method_id and m.enabled and not m.archived;
  if v_method_name is null then
    raise exception 'payment_method_unavailable';
  end if;

  select count(*)::int into v_pending
  from public.platform_payment_submissions s
  where s.firm_id = p_firm_id
    and s.status in ('pending_verification', 'under_review', 'info_required');

  if v_pending > 0 then
    raise exception 'pending_payment_exists';
  end if;

  v_ref := public.platform_next_payment_reference();
  v_inv_num := public.platform_allocate_invoice_number();
  v_period := trim(p_plan_name) || ' · ' || trim(p_billing_cycle);
  v_billing_email := public.firm_primary_billing_email(p_firm_id);

  insert into public.platform_subscription_invoices (
    firm_id,
    invoice_number,
    amount_php,
    due_date,
    period_label,
    status,
    sent_to_email,
    sent_at,
    operator_notes,
    created_by
  ) values (
    p_firm_id,
    v_inv_num,
    p_submitted_amount_php,
    v_due,
    v_period,
    'sent'::public.platform_invoice_status,
    v_billing_email,
    now(),
    'CounselOne subscription — manual payment pending verification',
    auth.uid()
  )
  returning id into v_invoice_id;

  insert into public.platform_payment_submissions (
    reference, firm_id, plan_id, plan_name, billing_cycle,
    payment_method_id, payment_method_name, sender_name, transaction_ref,
    expected_amount_php, submitted_amount_php, paid_on, remarks,
    proof_file_name, proof_storage_path, invoice_id, submitted_by
  ) values (
    v_ref, p_firm_id, trim(p_plan_id), trim(p_plan_name), p_billing_cycle,
    p_payment_method_id, v_method_name, trim(p_sender_name), trim(p_transaction_ref),
    p_expected_amount_php, p_submitted_amount_php, coalesce(p_paid_on, current_date),
    nullif(trim(p_remarks), ''), nullif(trim(p_proof_file_name), ''), nullif(trim(p_proof_storage_path), ''),
    v_invoice_id,
    auth.uid()
  )
  returning id into v_sub_id;

  update public.firm_subscription_profiles
  set
    billing_status = 'payment_pending',
    subscription_plan = trim(p_plan_id),
    billing_interval = trim(p_billing_cycle),
    monthly_amount_php = case
      when trim(p_billing_cycle) = 'annual' then round(p_submitted_amount_php / 12.0, 2)
      else p_submitted_amount_php
    end,
    updated_by = auth.uid()
  where firm_id = p_firm_id
    and billing_status is distinct from 'active'::public.firm_billing_status;

  perform public.log_audit_event(
    p_firm_id,
    'subscription.payment_submitted',
    'platform_payment_submission',
    v_sub_id,
    jsonb_build_object(
      'reference', v_ref,
      'amount_php', p_submitted_amount_php,
      'invoice_id', v_invoice_id,
      'invoice_number', v_inv_num
    )
  );

  return jsonb_build_object(
    'id', v_sub_id,
    'reference', v_ref,
    'invoice_id', v_invoice_id,
    'invoice_number', v_inv_num
  );
end;
$$;

-- Not granted to clients; only invoked from security-definer submit RPC.