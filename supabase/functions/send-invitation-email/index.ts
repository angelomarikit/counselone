// Deploy as Supabase Edge Function when RESEND_API_KEY is configured.
// Wire from application after create_firm_invitation / provision_firm (server-side only).

import 'jsr:@supabase/functions-js/edge-runtime.d.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const resendKey = Deno.env.get('RESEND_API_KEY')
  const from = Deno.env.get('EMAIL_FROM')
  const appBase = (Deno.env.get('APP_BASE_URL') ?? '').replace(/\/$/, '')

  if (!resendKey || !from || !appBase) {
    return new Response(JSON.stringify({ error: 'Email provider not configured' }), {
      status: 503,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const body = await req.json() as { to: string; token: string; firmName?: string }
  const link = `${appBase}/invite/accept?token=${encodeURIComponent(body.token)}`

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: body.to,
      subject: `Invitation to ${body.firmName ?? 'CounselOne'}`,
      html: `<p>You have been invited to join <strong>${body.firmName ?? 'a firm workspace'}</strong> on CounselOne.</p><p><a href="${link}">Accept invitation</a></p>`,
    }),
  })

  const result = await response.text()
  return new Response(result, {
    status: response.status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
})