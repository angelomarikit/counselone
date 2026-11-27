import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.49.1'
import { verifyOAuthState } from '../_shared/calendar-oauth.ts'

type Provider = 'google' | 'microsoft'

async function exchangeCode(provider: Provider, code: string, redirectUri: string) {
  const googleId = Deno.env.get('GOOGLE_CALENDAR_CLIENT_ID')
  const googleSecret = Deno.env.get('GOOGLE_CALENDAR_CLIENT_SECRET')
  const msId = Deno.env.get('MICROSOFT_CALENDAR_CLIENT_ID')
  const msSecret = Deno.env.get('MICROSOFT_CALENDAR_CLIENT_SECRET')

  if (provider === 'google') {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: googleId ?? '',
        client_secret: googleSecret ?? '',
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    })
    return res
  }

  const res = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: msId ?? '',
      client_secret: msSecret ?? '',
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  })
  return res
}

async function fetchAccountEmail(provider: Provider, accessToken: string): Promise<string | null> {
  if (provider === 'google') {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (!res.ok) return null
    const data = (await res.json()) as { email?: string }
    return data.email ?? null
  }
  const res = await fetch('https://graph.microsoft.com/v1.0/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!res.ok) return null
  const data = (await res.json()) as { mail?: string; userPrincipalName?: string }
  return data.mail ?? data.userPrincipalName ?? null
}

async function listCalendars(provider: Provider, accessToken: string) {
  if (provider === 'google') {
    const res = await fetch('https://www.googleapis.com/calendar/v3/users/me/calendarList', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (!res.ok) return []
    const data = (await res.json()) as { items?: { id: string; summary?: string; primary?: boolean }[] }
    return (data.items ?? []).map((c) => ({
      id: c.id,
      name: c.summary ?? c.id,
      primary: Boolean(c.primary),
    }))
  }
  const res = await fetch('https://graph.microsoft.com/v1.0/me/calendars', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!res.ok) return []
  const data = (await res.json()) as { value?: { id: string; name?: string; isDefaultCalendar?: boolean }[] }
  return (data.value ?? []).map((c) => ({
    id: c.id,
    name: c.name ?? c.id,
    primary: Boolean(c.isDefaultCalendar),
  }))
}

Deno.serve(async (req) => {
  const url = new URL(req.url)
  const code = url.searchParams.get('code')
  const stateToken = url.searchParams.get('state')
  const oauthError = url.searchParams.get('error')

  const appBase = Deno.env.get('APP_BASE_URL') ?? 'http://localhost:5173'
  const stateSecret = Deno.env.get('CALENDAR_OAUTH_STATE_SECRET')
  const redirectUri = Deno.env.get('CALENDAR_OAUTH_REDIRECT_URI')
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

  const failRedirect = (firmId: string | null, reason: string) =>
    Response.redirect(
      `${appBase}/app/${firmId ?? ''}/settings?calendar=error&reason=${encodeURIComponent(reason)}`,
      302,
    )

  if (oauthError) {
    return failRedirect(null, oauthError)
  }
  if (!code || !stateToken || !stateSecret || !redirectUri || !serviceKey) {
    return failRedirect(null, 'calendar_oauth_not_configured')
  }

  const state = await verifyOAuthState(stateSecret, stateToken)
  if (!state) {
    return failRedirect(null, 'invalid_oauth_state')
  }

  const tokenRes = await exchangeCode(state.provider, code, redirectUri)
  if (!tokenRes.ok) {
    console.error('token exchange failed', tokenRes.status, tokenRes.statusText)
    return failRedirect(state.firm_id, 'token_exchange_failed')
  }

  const tokens = (await tokenRes.json()) as {
    access_token: string
    refresh_token?: string
    expires_in?: number
    scope?: string
  }

  const admin = createClient(supabaseUrl, serviceKey)
  const email = await fetchAccountEmail(state.provider, tokens.access_token)
  const calendars = await listCalendars(state.provider, tokens.access_token)
  const primary = calendars.find((c) => c.primary) ?? calendars[0]

  const expiresAt = tokens.expires_in
    ? new Date(Date.now() + tokens.expires_in * 1000).toISOString()
    : null

  const { data: integration, error: upsertErr } = await admin
    .from('calendar_integrations')
    .upsert(
      {
        firm_id: state.firm_id,
        user_id: state.user_id,
        provider: state.provider,
        account_email: email,
        status: 'connected',
        available_calendars: calendars,
        selected_calendar_id: primary?.id ?? null,
        selected_calendar_name: primary?.name ?? null,
        last_sync_error: null,
      },
      { onConflict: 'firm_id,user_id,provider' },
    )
    .select('id')
    .single()

  if (upsertErr || !integration) {
    console.error('integration_save_failed', upsertErr?.code, upsertErr?.message)
    return failRedirect(state.firm_id, 'integration_save_failed')
  }

  const { error: secretErr } = await admin.from('calendar_integration_secrets').upsert({
    integration_id: integration.id,
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token ?? null,
    token_expires_at: expiresAt,
    token_scope: tokens.scope ?? null,
  })

  if (secretErr) {
    console.error('token_save_failed', secretErr.code, secretErr.message)
    return failRedirect(state.firm_id, 'token_save_failed')
  }

  await admin.rpc('log_audit_event', {
    p_firm_id: state.firm_id,
    p_action: 'calendar_integration.connected',
    p_entity_type: 'calendar_integration',
    p_entity_id: integration.id,
    p_metadata: { provider: state.provider, email },
  })

  return Response.redirect(
    `${appBase}/app/${state.firm_id}/settings?calendar=connected&provider=${state.provider}`,
    302,
  )
})