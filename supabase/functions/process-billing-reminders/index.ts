// Daily cron: queues payment & trial reminders (in-app + email outbox). Does not call Resend.
// Invoked by pg_cron (apikey = service role) or external scheduler (x-cron-secret).

import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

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

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) {
    return new Response(JSON.stringify({ error: 'missing_service_config' }), {
      status: 503,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const supabase = createClient(url, serviceKey)
  const asOf = new Date().toISOString().slice(0, 10)
  const { data, error } = await supabase.rpc('run_scheduled_billing_notifications')
  const { data: retainerAdvance, error: retainerAdvanceError } = await supabase.rpc('advance_retainer_periods', {
    p_as_of: asOf,
  })

  const resendKey = Deno.env.get('RESEND_API_KEY')
  const emailFrom = Deno.env.get('EMAIL_FROM')
  let delivery: Record<string, unknown> | null = null

  if (!error && resendKey && emailFrom) {
    const { flushPendingNotificationDeliveries } = await import('../_shared/notification-deliveries.ts')
    delivery = await flushPendingNotificationDeliveries(supabase, { resendKey, emailFrom, limit: 50 })
  }

  return new Response(
    JSON.stringify({
      data,
      error: error?.message ?? null,
      retainer_advance: retainerAdvance,
      retainer_advance_error: retainerAdvanceError?.message ?? null,
      delivery,
    }),
    {
      status: error ? 500 : 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    },
  )
})