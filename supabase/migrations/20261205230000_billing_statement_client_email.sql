-- Email clients when a billing statement is issued (BS document), not only on formal invoice.

insert into public.email_templates (
  template_key, firm_id, audience, title, description, subject_template, body_template, variable_hints, sort_order
)
select
  v.template_key,
  v.firm_id,
  v.audience,
  v.title,
  v.description,
  v.subject_template,
  v.body_template,
  v.variable_hints,
  v.sort_order
from (
  values (
    'client_billing_statement_issued'::text,
    null::uuid,
    'client'::text,
    'Billing statement issued (preview)'::text,
    'When a firm issues a billing statement to a client before payment.'::text,
    'Billing statement {{billing_statement_number}} from {{firm_name}}'::text,
    E'Dear {{client_name}},\n\nPlease find your billing statement {{billing_statement_number}} for {{currency}} {{total}}, due {{due_date}}.\n\n{{firm_name}}'::text,
    array['client_name', 'billing_statement_number', 'firm_name', 'currency', 'total', 'due_date']::text[],
    19::int
  )
) as v(template_key, firm_id, audience, title, description, subject_template, body_template, variable_hints, sort_order)
where not exists (
  select 1 from public.email_templates t
  where t.template_key = v.template_key and t.firm_id is null
);

create or replace function public.firm_notify_client_billing_statement_issued(
  p_firm_id uuid,
  p_invoice_id uuid,
  p_recipient_contact_ids uuid[] default null,
  p_delivery_key_prefix text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_settings public.firm_billing_notification_settings%rowtype;
  v_firm_name text;
  v_vars jsonb;
  v_subj text;
  v_body text;
  v_key text;
  v_email_id uuid;
  v_rec record;
  v_queued int := 0;
  v_skipped int := 0;
  v_matched int := 0;
  v_use_ids uuid[];
begin
  if not public.has_permission(p_firm_id, 'billing.issue') then
    raise exception 'missing_permission';
  end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id;
  if not found then
    raise exception 'invoice_not_found';
  end if;
  if v_inv.billing_statement_number is null then
    raise exception 'billing_statement_not_issued';
  end if;

  select * into v_settings from public.firm_billing_notification_settings where firm_id = p_firm_id;
  if found and not coalesce(v_settings.auto_notify_on_issue, true) then
    return jsonb_build_object('skipped', true, 'reason', 'auto_notify_disabled');
  end if;

  select name into v_firm_name from public.firms where id = p_firm_id;

  v_key := coalesce(nullif(trim(p_delivery_key_prefix), ''), format('client_bs_issued:%s', p_invoice_id));

  perform public.queue_notification_delivery(
    p_firm_id,
    'client_billing_statement_issued',
    'in_app',
    null,
    format('Billing statement issued — %s', v_inv.billing_statement_number),
    format(
      'Billing statement %s issued. Total %s %s, due %s.',
      v_inv.billing_statement_number,
      v_inv.currency,
      to_char(v_inv.total, 'FM999,999,990.00'),
      coalesce(v_inv.due_date::text, '—')
    ),
    'invoice',
    p_invoice_id,
    v_key || ':in_app',
    jsonb_build_object('billing_statement_number', v_inv.billing_statement_number, 'total', v_inv.total)
  );

  if p_recipient_contact_ids is not null and cardinality(p_recipient_contact_ids) > 0 then
    v_use_ids := p_recipient_contact_ids;
  else
    v_use_ids := null;
  end if;

  for v_rec in
    select r.recipient_id as id, r.email, r.display_name
    from public.list_invoice_email_recipients(p_firm_id, p_invoice_id) r
    where (v_use_ids is null and r.default_selected)
       or (v_use_ids is not null and r.recipient_id = any (v_use_ids))
  loop
    v_matched := v_matched + 1;
    v_vars := jsonb_build_object(
      'client_name', coalesce(v_rec.display_name, 'Client'),
      'billing_statement_number', v_inv.billing_statement_number,
      'firm_name', coalesce(v_firm_name, 'Firm'),
      'currency', v_inv.currency,
      'total', to_char(v_inv.total, 'FM999,999,990.00'),
      'due_date', coalesce(v_inv.due_date::text, '')
    );

    select t.subject, t.body into v_subj, v_body
    from public.resolve_email_template('client_billing_statement_issued', p_firm_id, v_vars) t;

    v_subj := coalesce(
      v_subj,
      format('Billing statement %s from %s', v_inv.billing_statement_number, coalesce(v_firm_name, ''))
    );
    v_body := coalesce(v_body, format(
      E'Dear %s,\n\nPlease find your billing statement %s for %s %s, due %s.\n\n%s',
      coalesce(v_rec.display_name, 'Client'),
      v_inv.billing_statement_number,
      v_inv.currency,
      to_char(v_inv.total, 'FM999,999,990.00'),
      coalesce(v_inv.due_date::text, '—'),
      coalesce(v_firm_name, '')
    ));

    select public.queue_notification_delivery(
      p_firm_id,
      'client_billing_statement_issued',
      'email',
      v_rec.email,
      v_subj,
      v_body,
      'invoice',
      p_invoice_id,
      v_key || ':email:' || v_rec.id::text,
      jsonb_build_object(
        'to', v_rec.email,
        'recipient_id', v_rec.id,
        'invoice_id', p_invoice_id,
        'billing_statement_number', v_inv.billing_statement_number
      )
    ) into v_email_id;

    if v_email_id is not null then
      v_queued := v_queued + 1;
    else
      v_skipped := v_skipped + 1;
    end if;
  end loop;

  if v_matched = 0 then
    return jsonb_build_object('skipped_email', true, 'reason', 'no_recipients');
  end if;

  return jsonb_build_object('queued_email_count', v_queued, 'skipped', v_skipped);
end;
$$;

grant execute on function public.firm_notify_client_billing_statement_issued(uuid, uuid, uuid[], text) to authenticated;

create or replace function public.firm_resend_client_billing_statement_notification(
  p_firm_id uuid,
  p_invoice_id uuid,
  p_recipient_contact_ids uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_key text;
begin
  if not public.has_permission(p_firm_id, 'billing.issue') then
    raise exception 'missing_permission';
  end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id;
  if not found or v_inv.billing_statement_number is null then
    raise exception 'billing_statement_not_issued';
  end if;
  if v_inv.status = 'draft' then
    raise exception 'billing_statement_not_issued';
  end if;

  v_key := format('client_bs_issued:%s:resend:%s', p_invoice_id, floor(extract(epoch from now()))::bigint);

  return public.firm_notify_client_billing_statement_issued(
    p_firm_id, p_invoice_id, p_recipient_contact_ids, v_key
  );
end;
$$;

grant execute on function public.firm_resend_client_billing_statement_notification(uuid, uuid, uuid[]) to authenticated;

drop function if exists public.issue_billing_statement(uuid, uuid, date);

create or replace function public.issue_billing_statement(
  p_firm_id uuid,
  p_invoice_id uuid,
  p_due_date date default null,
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
  v_bs_num text;
  v_notify jsonb := '{}'::jsonb;
begin
  if not public.has_permission(p_firm_id, 'billing.issue') then raise exception 'missing_billing_issue'; end if;
  if not public.user_can_access_invoice(p_firm_id, p_invoice_id) then raise exception 'invoice_access_denied'; end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id for update;
  if not found then raise exception 'invoice_not_found'; end if;
  if v_inv.status <> 'draft' then raise exception 'billing_statement_not_draft'; end if;
  if v_inv.billing_statement_number is not null then raise exception 'billing_statement_already_issued'; end if;

  v_bs_num := public.next_billing_statement_number(p_firm_id);

  update public.invoices
  set status = 'pending_payment',
      billing_statement_number = v_bs_num,
      billing_statement_issued_at = current_date,
      due_date = coalesce(p_due_date, v_inv.due_date, current_date + 30),
      amount_paid = 0,
      updated_at = now()
  where id = p_invoice_id;

  perform public.log_audit_event(
    p_firm_id, 'billing_statement.issued', 'invoice', p_invoice_id,
    jsonb_build_object('billing_statement_number', v_bs_num)
  );

  if coalesce(p_notify_client, true) then
    v_notify := public.firm_notify_client_billing_statement_issued(p_firm_id, p_invoice_id, p_recipient_contact_ids);
  end if;

  return jsonb_build_object(
    'billing_statement_number', v_bs_num,
    'status', 'pending_payment',
    'notification', v_notify
  );
end;
$$;

grant execute on function public.issue_billing_statement(uuid, uuid, date, boolean, uuid[]) to authenticated;