// Flush pending notification_deliveries via Resend (invoice issued, reminders, etc.).

import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { flushPendingNotificationDeliveries } from '../_shared/notification-deliveries.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-cron-secret',
}

function isAuthorized(req: Request): boolean {
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const cronSecret = Deno.env.get('CRON_SECRET')
  const apikey = req.headers.get('apikey') ?? ''
  const auth = req.headers.get('Authorization') ?? ''
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  const cronHeader = req.headers.get('x-cron-secret') ?? ''

  if (serviceKey && (apikey === serviceKey || bearer === serviceKey)) return true
  if (cronSecret && cronHeader === cronSecret) return true
  return false
}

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

  if (!isAuthorized(req)) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const resendKey = Deno.env.get('RESEND_API_KEY')
  const emailFrom = Deno.env.get('EMAIL_FROM')
  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

  if (!resendKey || !emailFrom) {
    return new Response(JSON.stringify({ error: 'email_provider_not_configured' }), {
      status: 503,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  if (!url || !serviceKey) {
    return new Response(JSON.stringify({ error: 'missing_service_config' }), {
      status: 503,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  let limit = 25
  try {
    const body = await req.json().catch(() => ({}))
    if (typeof body?.limit === 'number') limit = body.limit
  } catch {
    /* empty body ok */
  }

  const supabase = createClient(url, serviceKey)
  const summary = await flushPendingNotificationDeliveries(supabase, {
    resendKey,
    emailFrom,
    limit,
  })

  return new Response(JSON.stringify({ ok: true, ...summary }), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
})