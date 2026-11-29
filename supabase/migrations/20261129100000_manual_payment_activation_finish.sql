-- Manual payment activation — subscription invoice on submit, firmer reject handling, admin proof metadata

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
  v_inv_num := public.platform_next_invoice_number();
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

-- Admin review: rejection restores billing state when still on trial
create or replace function public.platform_review_payment_submission(
  p_submission_id uuid,
  p_action text,
  p_admin_remarks text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub public.platform_payment_submissions;
  v_prof public.firm_subscription_profiles%rowtype;
  v_base timestamptz;
  v_new_end timestamptz;
  v_interval interval;
  v_other_pending int;
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;

  select * into v_sub from public.platform_payment_submissions where id = p_submission_id for update;
  if not found then
    raise exception 'payment_submission_not_found';
  end if;

  if p_action = 'reject' then
    update public.platform_payment_submissions set
      status = 'rejected',
      admin_remarks = nullif(trim(p_admin_remarks), ''),
      reviewed_by = auth.uid(),
      reviewed_at = now()
    where id = p_submission_id;

    select count(*)::int into v_other_pending
    from public.platform_payment_submissions s
    where s.firm_id = v_sub.firm_id
      and s.id <> p_submission_id
      and s.status in ('pending_verification', 'under_review', 'info_required');

    if v_other_pending = 0 then
      select * into v_prof from public.firm_subscription_profiles where firm_id = v_sub.firm_id for update;
      if v_prof.billing_status = 'payment_pending'::public.firm_billing_status
        and v_prof.billing_status is distinct from 'active'::public.firm_billing_status then
        update public.firm_subscription_profiles set
          billing_status = 'none'::public.firm_billing_status,
          updated_by = auth.uid()
        where firm_id = v_sub.firm_id;
      end if;
    end if;

    perform public.log_audit_event(
      v_sub.firm_id, 'subscription.payment_rejected', 'platform_payment_submission', p_submission_id,
      jsonb_build_object('reference', v_sub.reference)
    );
    return jsonb_build_object('status', 'rejected');
  end if;

  if p_action = 'request_info' then
    update public.platform_payment_submissions set
      status = 'info_required',
      admin_remarks = nullif(trim(p_admin_remarks), ''),
      reviewed_by = auth.uid(),
      reviewed_at = now()
    where id = p_submission_id;
    return jsonb_build_object('status', 'info_required');
  end if;

  if p_action <> 'approve' then
    raise exception 'invalid_action';
  end if;

  if v_sub.status = 'approved' then
    raise exception 'already_approved';
  end if;

  select * into v_prof from public.firm_subscription_profiles where firm_id = v_sub.firm_id for update;

  v_interval := case when v_sub.billing_cycle = 'annual' then interval '1 year' else interval '1 month' end;

  if v_prof.account_type = 'trial' and v_prof.trial_ends_at is not null and v_prof.trial_ends_at > now() then
    v_base := v_prof.trial_ends_at;
  elsif v_prof.subscription_period_ends_at is not null and v_prof.subscription_period_ends_at > now() then
    v_base := v_prof.subscription_period_ends_at;
  else
    v_base := now();
  end if;

  v_new_end := v_base + v_interval;

  update public.firm_subscription_profiles set
    account_type = case when account_type = 'partner' then account_type else 'standard'::public.firm_account_type end,
    billing_status = 'active',
    subscription_period_ends_at = v_new_end,
    subscription_plan = v_sub.plan_id,
    billing_interval = v_sub.billing_cycle,
    monthly_amount_php = case
      when v_sub.billing_cycle = 'annual' then round(v_sub.submitted_amount_php / 12.0, 2)
      else v_sub.submitted_amount_php
    end,
    updated_by = auth.uid()
  where firm_id = v_sub.firm_id;

  update public.platform_payment_submissions set
    status = 'approved',
    admin_remarks = nullif(trim(p_admin_remarks), ''),
    reviewed_by = auth.uid(),
    reviewed_at = now()
  where id = p_submission_id;

  if v_sub.invoice_id is not null then
    perform public.platform_mark_invoice_paid(v_sub.invoice_id);
  end if;

  perform public.log_audit_event(
    v_sub.firm_id,
    'subscription.payment_approved',
    'platform_payment_submission',
    p_submission_id,
    jsonb_build_object(
      'reference', v_sub.reference,
      'subscription_period_ends_at', v_new_end,
      'billing_cycle', v_sub.billing_cycle
    )
  );

  return jsonb_build_object(
    'status', 'approved',
    'subscription_period_ends_at', v_new_end
  );
end;
$$;

-- Out-parameter row type changed (proof path, invoice, review fields) — must drop first
drop function if exists public.platform_list_payment_submissions(public.platform_payment_submission_status, integer);

create or replace function public.platform_list_payment_submissions(
  p_status public.platform_payment_submission_status default null,
  p_limit int default 100
)
returns table (
  id uuid,
  reference text,
  firm_id uuid,
  firm_name text,
  plan_id text,
  plan_name text,
  billing_cycle text,
  payment_method_name text,
  expected_amount_php numeric,
  submitted_amount_php numeric,
  transaction_ref text,
  paid_on date,
  status public.platform_payment_submission_status,
  submitted_at timestamptz,
  proof_file_name text,
  proof_storage_path text,
  invoice_id uuid,
  invoice_number text,
  admin_remarks text,
  reviewed_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;

  return query
  select
    s.id,
    s.reference,
    s.firm_id,
    f.name,
    s.plan_id,
    s.plan_name,
    s.billing_cycle,
    s.payment_method_name,
    s.expected_amount_php,
    s.submitted_amount_php,
    s.transaction_ref,
    s.paid_on,
    s.status,
    s.created_at,
    s.proof_file_name,
    s.proof_storage_path,
    s.invoice_id,
    i.invoice_number,
    s.admin_remarks,
    s.reviewed_at
  from public.platform_payment_submissions s
  join public.firms f on f.id = s.firm_id
  left join public.platform_subscription_invoices i on i.id = s.invoice_id
  where p_status is null or s.status = p_status
  order by s.created_at desc
  limit greatest(least(coalesce(p_limit, 100), 200), 1);
end;
$$;

grant execute on function public.platform_list_payment_submissions(public.platform_payment_submission_status, integer) to authenticated;

-- Firm payment status: include linked platform invoice number
drop function if exists public.firm_get_payment_submission(uuid, text);

create or replace function public.firm_get_payment_submission(p_firm_id uuid, p_reference text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row public.platform_payment_submissions;
  v_invoice_number text;
begin
  if not public.has_active_firm_membership(p_firm_id) or not public.has_permission(p_firm_id, 'settings.read') then
    raise exception 'missing_permission';
  end if;

  select s.* into v_row
  from public.platform_payment_submissions s
  where s.firm_id = p_firm_id and s.reference = p_reference;

  if not found then
    raise exception 'payment_submission_not_found';
  end if;

  if v_row.invoice_id is not null then
    select i.invoice_number into v_invoice_number
    from public.platform_subscription_invoices i
    where i.id = v_row.invoice_id;
  end if;

  return to_jsonb(v_row) || jsonb_build_object('invoice_number', v_invoice_number);
end;
$$;

grant execute on function public.firm_get_payment_submission(uuid, text) to authenticated;