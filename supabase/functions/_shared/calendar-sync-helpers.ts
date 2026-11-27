export type ShareSettings = {
  title_mode?: 'generic' | 'full'
  include_description?: boolean
  include_matter_ref?: boolean
}

const GENERIC: Record<string, string> = {
  deadline: 'Legal deadline (CounselOne)',
  hearing: 'Court hearing (CounselOne)',
  meeting: 'Client meeting (CounselOne)',
  reminder: 'Legal reminder (CounselOne)',
  other: 'CounselOne appointment',
  task: 'CounselOne task',
}

export function externalTitle(
  kind: string,
  title: string,
  matterRef: string | null,
  share: ShareSettings,
): string {
  let base =
    share.title_mode === 'full'
      ? title
      : (GENERIC[kind] ?? GENERIC.other)

  if (share.title_mode === 'full' && share.include_matter_ref && matterRef) {
    base = `${base} (${matterRef})`
  }
  return base.slice(0, 250)
}

export function externalDescription(
  description: string | null,
  share: ShareSettings,
): string | undefined {
  if (!share.include_description) return undefined
  const text = (description ?? '').trim()
  return text ? text.slice(0, 4000) : undefined
}

export function toGoogleEvent(
  row: SyncRow,
  share: ShareSettings,
  timeZone: string,
): Record<string, unknown> {
  const title = externalTitle(row.kind, row.title, row.matter_reference, share)
  const body: Record<string, unknown> = {
    summary: title,
    description: externalDescription(row.description, share),
  }
  if (row.all_day) {
    const d = row.starts_at.slice(0, 10)
    body.start = { date: d }
    body.end = { date: d }
  } else {
    body.start = { dateTime: row.starts_at, timeZone }
    body.end = {
      dateTime: row.ends_at ?? row.starts_at,
      timeZone,
    }
  }
  return body
}

export function toMicrosoftEvent(row: SyncRow, share: ShareSettings, timeZone: string) {
  const title = externalTitle(row.kind, row.title, row.matter_reference, share)
  const description = externalDescription(row.description, share)
  if (row.all_day) {
    return {
      subject: title,
      body: description ? { contentType: 'text', content: description } : undefined,
      start: { dateTime: row.starts_at.slice(0, 10), timeZone },
      end: { dateTime: row.starts_at.slice(0, 10), timeZone },
      isAllDay: true,
    }
  }
  return {
    subject: title,
    body: description ? { contentType: 'text', content: description } : undefined,
    start: { dateTime: row.starts_at, timeZone },
    end: { dateTime: row.ends_at ?? row.starts_at, timeZone },
    isAllDay: false,
  }
}

export type SyncRow = {
  source_type: 'event' | 'task'
  source_id: string
  title: string
  description: string | null
  kind: string
  starts_at: string
  ends_at: string | null
  all_day: boolean
  matter_reference: string | null
  updated_at: string
}

export async function refreshAccessToken(
  provider: 'google' | 'microsoft',
  refreshToken: string,
): Promise<{ access_token: string; expires_in?: number } | null> {
  if (provider === 'google') {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: Deno.env.get('GOOGLE_CALENDAR_CLIENT_ID') ?? '',
        client_secret: Deno.env.get('GOOGLE_CALENDAR_CLIENT_SECRET') ?? '',
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
    })
    if (!res.ok) return null
    return (await res.json()) as { access_token: string; expires_in?: number }
  }
  const res = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: Deno.env.get('MICROSOFT_CALENDAR_CLIENT_ID') ?? '',
      client_secret: Deno.env.get('MICROSOFT_CALENDAR_CLIENT_SECRET') ?? '',
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  })
  if (!res.ok) return null
  return (await res.json()) as { access_token: string; expires_in?: number }
}