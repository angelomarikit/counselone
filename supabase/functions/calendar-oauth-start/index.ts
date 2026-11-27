import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { corsHeaders, jsonResponse, signOAuthState, requireUser } from '../_shared/calendar-oauth.ts'

type Provider = 'google' | 'microsoft'

function providerEnv(provider: Provider) {
  if (provider === 'google') {
    return {
      clientId: Deno.env.get('GOOGLE_CALENDAR_CLIENT_ID'),
      clientSecret: Deno.env.get('GOOGLE_CALENDAR_CLIENT_SECRET'),
      scope:
        'openid email profile https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly',
      authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    }
  }
  return {
    clientId: Deno.env.get('MICROSOFT_CALENDAR_CLIENT_ID'),
    clientSecret: Deno.env.get('MICROSOFT_CALENDAR_CLIENT_SECRET'),
    scope: 'openid email offline_access User.Read Calendars.ReadWrite',
    authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
  const stateSecret = Deno.env.get('CALENDAR_OAUTH_STATE_SECRET')
  const redirectUri = Deno.env.get('CALENDAR_OAUTH_REDIRECT_URI')

  if (!stateSecret || !redirectUri) {
    return jsonResponse({ error: 'calendar_oauth_not_configured', code: 'calendar_oauth_not_configured' }, 503)
  }

  const user = await requireUser(req, supabaseUrl, anonKey)
  if (!user?.id) return jsonResponse({ error: 'not_authenticated' }, 401)

  const body = (await req.json()) as { firm_id?: string; provider?: Provider }
  const firmId = body.firm_id?.trim()
  const provider = body.provider
  if (!firmId || (provider !== 'google' && provider !== 'microsoft')) {
    return jsonResponse({ error: 'invalid_request' }, 400)
  }

  const cfg = providerEnv(provider)
  if (!cfg.clientId || !cfg.clientSecret) {
    return jsonResponse({ error: 'calendar_provider_not_configured', provider }, 503)
  }

  const state = await signOAuthState(stateSecret, {
    firm_id: firmId,
    user_id: user.id,
    provider,
    exp: Math.floor(Date.now() / 1000) + 900,
    nonce: crypto.randomUUID(),
  })

  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: cfg.scope,
    state,
  })
  if (provider === 'google') {
    params.set('access_type', 'offline')
    params.set('prompt', 'consent')
  } else {
    params.set('response_mode', 'query')
    params.set('prompt', 'consent')
  }

  return jsonResponse({ url: `${cfg.authUrl}?${params.toString()}` })
})