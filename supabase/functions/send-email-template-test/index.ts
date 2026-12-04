// Platform admin: send a rendered email template to an address via Resend (inbox preview).

import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function textToHtml(text: string): string {
  const escaped = text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
  return `<div style="font-family:system-ui,sans-serif;line-height:1.5;white-space:pre-wrap">${escaped}</div>`
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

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
    to?: string
    template_key?: string
    firm_id?: string | null
    vars?: Record<string, string>
  }

  const to = body.to?.trim() ?? ''
  const templateKey = body.template_key?.trim() ?? ''

  if (!to || !EMAIL_RE.test(to)) {
    return new Response(JSON.stringify({ error: 'invalid_recipient_email' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  if (!templateKey) {
    return new Response(JSON.stringify({ error: 'template_key_required' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
  })

  const { data: isAdmin, error: adminErr } = await userClient.rpc('is_platform_admin')
  if (adminErr || !isAdmin) {
    return new Response(JSON.stringify({ error: 'platform_admin_required' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const vars = body.vars && typeof body.vars === 'object' ? body.vars : {}
  const firmId = body.firm_id ?? null

  const { data: previewRows, error: previewErr } = await userClient.rpc('platform_preview_email_template', {
    p_template_key: templateKey,
    p_firm_id: firmId,
    p_vars: vars,
  })

  if (previewErr) {
    return new Response(JSON.stringify({ error: previewErr.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const preview = Array.isArray(previewRows) ? previewRows[0] : previewRows
  const subjectTemplate = (preview as { subject?: string })?.subject
  const bodyTemplate = (preview as { body?: string })?.body

  if (!subjectTemplate || !bodyTemplate) {
    return new Response(JSON.stringify({ error: 'email_template_not_found' }), {
      status: 404,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const subject = `[CounselOne test] ${subjectTemplate}`
  const bodyText =
    `${bodyTemplate}\n\n---\nThis is a test message sent from CounselOne platform admin (template: ${templateKey}).`

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: emailFrom,
      to: [to],
      subject,
      text: bodyText,
      html: textToHtml(bodyText),
      tags: [
        { name: 'kind', value: 'email_template_test' },
        { name: 'template_key', value: templateKey },
      ],
    }),
  })

  const raw = await response.text()
  if (!response.ok) {
    return new Response(JSON.stringify({ error: 'resend_failed', detail: raw.slice(0, 500) }), {
      status: 502,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  let resendId: string | undefined
  try {
    const parsed = JSON.parse(raw) as { id?: string }
    resendId = parsed.id
  } catch {
    /* ignore */
  }

  return new Response(JSON.stringify({ ok: true, to, template_key: templateKey, resend_id: resendId ?? null }), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
})