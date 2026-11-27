import { getSupabaseConfig } from '@/lib/env'
import { supabase } from '@/lib/supabase'

export type CalendarProvider = 'google' | 'microsoft'

type EdgeErrorBody = {
  error?: string
  code?: string
  provider?: CalendarProvider
  url?: string
}

async function sessionHeaders(): Promise<HeadersInit> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('not_authenticated')
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    apikey: getSupabaseConfig().anonKey ?? '',
  }
}

function functionsUrl(path: string) {
  const { url } = getSupabaseConfig()
  if (!url) throw new Error('supabase_not_configured')
  return `${url}/functions/v1/${path}`
}

export async function startCalendarOAuth(firmId: string, provider: CalendarProvider): Promise<string> {
  const res = await fetch(functionsUrl('calendar-oauth-start'), {
    method: 'POST',
    headers: await sessionHeaders(),
    body: JSON.stringify({ firm_id: firmId, provider }),
  })
  const body = (await res.json()) as EdgeErrorBody
  if (!res.ok) {
    throw new Error(body.error ?? body.code ?? 'oauth_start_failed')
  }
  if (!body.url) throw new Error('oauth_url_missing')
  return body.url
}

export async function runCalendarSync(firmId: string, integrationId: string) {
  const res = await fetch(functionsUrl('calendar-sync'), {
    method: 'POST',
    headers: await sessionHeaders(),
    body: JSON.stringify({ firm_id: firmId, integration_id: integrationId }),
  })
  const body = (await res.json()) as EdgeErrorBody & {
    ok?: boolean
    pushed?: number
    updated?: number
    failed?: number
    total?: number
    last_sync_error?: string | null
  }
  if (!res.ok) {
    throw new Error(body.error ?? 'sync_failed')
  }
  return body
}

export function isCalendarOAuthConfiguredError(code: string | undefined) {
  return code === 'calendar_oauth_not_configured' || code === 'calendar_provider_not_configured'
}

/** Public URL — must match Google/Microsoft app redirect URI and Supabase secret CALENDAR_OAUTH_REDIRECT_URI. */
export function calendarOAuthCallbackUrl(): string | null {
  const { url } = getSupabaseConfig()
  if (!url) return null
  return `${url.replace(/\/$/, '')}/functions/v1/calendar-oauth-callback`
}