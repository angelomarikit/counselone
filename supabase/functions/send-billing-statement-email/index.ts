/** Send billing statement email with PDF attachment via Resend (immediate; no outbox flush required). */

import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { sendViaResend } from '../_shared/resend-send.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

type Recipient = { recipient_id: string; email: string; display_name?: string }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'method_not_allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const resendKey = Deno.env.get('RESEND_API_KEY')
  const emailFrom = Deno.env.get('EMAIL_FROM')
  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')

  if (!resendKey || !emailFrom || !url || !serviceKey || !anonKey) {
    return new Response(JSON.stringify({ error: 'server_not_configured' }), {
      status: 503,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const body = (await req.json()) as {
    firm_id?: string
    invoice_id?: string
    subject?: string
    body_text?: string
    pdf_filename?: string
    pdf_base64?: string
    recipient_ids?: string[]
    delivery_kind?: 'client_billing_statement_issued' | 'client_invoice_issued'
  }

  const deliveryKind =
    body.delivery_kind === 'client_invoice_issued'
      ? 'client_invoice_issued'
      : 'client_billing_statement_issued'

  const firmId = body.firm_id?.trim()
  const invoiceId = body.invoice_id?.trim()
  const subject = body.subject?.trim()
  const bodyText = body.body_text?.trim()
  const pdfFilename = body.pdf_filename?.trim()
  const pdfBase64 = body.pdf_base64?.trim()
  const recipientIds = body.recipient_ids ?? []

  if (!firmId || !invoiceId || !subject || !bodyText || !pdfFilename || !pdfBase64 || recipientIds.length === 0) {
    return new Response(JSON.stringify({ error: 'invalid_payload' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data: can, error: permErr } = await userClient.rpc('has_permission', {
    p_firm_id: firmId,
    p_permission_code: 'billing.issue',
  })
  if (permErr || !can) {
    return new Response(JSON.stringify({ error: 'forbidden' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const { data: recipRows, error: listErr } = await userClient.rpc('list_invoice_email_recipients', {
    p_firm_id: firmId,
    p_invoice_id: invoiceId,
  })
  if (listErr) {
    return new Response(JSON.stringify({ error: listErr.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const allowed = new Map<string, Recipient>()
  for (const r of (recipRows ?? []) as Recipient[]) {
    if (r.recipient_id && r.email?.trim()) allowed.set(r.recipient_id, r)
  }

  const service = createClient(url, serviceKey)
  const attachments = [{ filename: pdfFilename, content: pdfBase64 }]
  let sent = 0
  const errors: string[] = []
  const sendKey = `client_bs_direct:${invoiceId}:${Date.now()}`

  for (const id of recipientIds) {
    const rec = allowed.get(id)
    if (!rec) {
      errors.push(`unknown_recipient:${id}`)
      continue
    }
    const personalizedBody = bodyText.replaceAll('{{client_name}}', rec.display_name?.trim() || 'Client')
    try {
      const { id: resendId } = await sendViaResend({
        resendKey,
        emailFrom,
        to: rec.email.trim(),
        subject,
        text: personalizedBody,
        tags: [{ name: 'kind', value: deliveryKind }],
        attachments,
      })
      sent += 1
      await service.from('notification_deliveries').insert({
        firm_id: firmId,
        kind: deliveryKind,
        channel: 'email',
        status: 'sent',
        recipient_email: rec.email.trim(),
        subject,
        body_text: personalizedBody,
        entity_type: 'invoice',
        entity_id: invoiceId,
        idempotency_key: `${sendKey}:email:${id}`,
        scheduled_for: new Date().toISOString(),
        processed_at: new Date().toISOString(),
        payload: {
          to: rec.email.trim(),
          recipient_id: id,
          invoice_id: invoiceId,
          resend_id: resendId,
          attachment_filename: pdfFilename,
          attachment_included: true,
        },
      })
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e))
    }
  }

  if (sent === 0) {
    return new Response(JSON.stringify({ error: 'send_failed', details: errors }), {
      status: 502,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  return new Response(JSON.stringify({ ok: true, sent, errors }), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
})