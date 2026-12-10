-- Preview + custom send for billing statement emails (compose UI); PDF attached via outbox payload.

create or replace function public.preview_client_billing_statement_email(p_firm_id uuid, p_invoice_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_firm_name text;
  v_client_name text;
  v_vars jsonb;
  v_subj text;
  v_body text;
begin
  if not public.has_permission(p_firm_id, 'billing.issue') then
    raise exception 'missing_permission';
  end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id;
  if not found then raise exception 'invoice_not_found'; end if;
  if v_inv.billing_statement_number is null then raise exception 'billing_statement_not_issued'; end if;

  select name into v_firm_name from public.firms where id = p_firm_id;
  select coalesce(c.display_name, 'Client') into v_client_name
  from public.contacts c
  where c.id = v_inv.client_contact_id;

  v_vars := jsonb_build_object(
    'client_name', v_client_name,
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
    v_client_name,
    v_inv.billing_statement_number,
    v_inv.currency,
    to_char(v_inv.total, 'FM999,999,990.00'),
    coalesce(v_inv.due_date::text, '—'),
    coalesce(v_firm_name, '')
  ));

  return jsonb_build_object(
    'subject', v_subj,
    'body_text', v_body,
    'billing_statement_number', v_inv.billing_statement_number
  );
end;
$$;

grant execute on function public.preview_client_billing_statement_email(uuid, uuid) to authenticated;

create or replace function public.firm_send_client_billing_statement_email(
  p_firm_id uuid,
  p_invoice_id uuid,
  p_recipient_contact_ids uuid[],
  p_subject text,
  p_body_text text,
  p_pdf_filename text,
  p_pdf_base64 text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_key text;
  v_rec record;
  v_queued int := 0;
  v_skipped int := 0;
  v_matched int := 0;
  v_subj text;
  v_body text;
  v_email_id uuid;
  v_body_personal text;
  v_attachments jsonb;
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

  if p_recipient_contact_ids is null or cardinality(p_recipient_contact_ids) = 0 then
    return jsonb_build_object('skipped_email', true, 'reason', 'no_recipients');
  end if;

  v_subj := nullif(trim(p_subject), '');
  v_body := nullif(trim(p_body_text), '');
  if v_subj is null or v_body is null then
    raise exception 'email_subject_body_required';
  end if;

  if nullif(trim(p_pdf_filename), '') is null or nullif(trim(p_pdf_base64), '') is null then
    raise exception 'billing_pdf_required';
  end if;

  v_attachments := jsonb_build_array(
    jsonb_build_object(
      'filename', trim(p_pdf_filename),
      'content', trim(p_pdf_base64)
    )
  );

  v_key := format('client_bs_send:%s:%s', p_invoice_id, floor(extract(epoch from now()))::bigint);

  for v_rec in
    select r.recipient_id as id, r.email, r.display_name
    from public.list_invoice_email_recipients(p_firm_id, p_invoice_id) r
    where r.recipient_id = any (p_recipient_contact_ids)
  loop
    v_matched := v_matched + 1;
    v_body_personal := replace(v_body, '{{client_name}}', coalesce(v_rec.display_name, 'Client'));

    select public.queue_notification_delivery(
      p_firm_id,
      'client_billing_statement_issued',
      'email',
      v_rec.email,
      v_subj,
      v_body_personal,
      'invoice',
      p_invoice_id,
      v_key || ':email:' || v_rec.id::text,
      jsonb_build_object(
        'to', v_rec.email,
        'recipient_id', v_rec.id,
        'invoice_id', p_invoice_id,
        'billing_statement_number', v_inv.billing_statement_number,
        'attachments', v_attachments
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

grant execute on function public.firm_send_client_billing_statement_email(
  uuid, uuid, uuid[], text, text, text, text
) to authenticated;