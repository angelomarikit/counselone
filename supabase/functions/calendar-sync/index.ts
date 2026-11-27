import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.49.1'
import { corsHeaders, corsPreflightResponse, jsonResponse, requireUser } from '../_shared/calendar-oauth.ts'
import {
  refreshAccessToken,
  toGoogleEvent,
  toMicrosoftEvent,
  type ShareSettings,
  type SyncRow,
} from '../_shared/calendar-sync-helpers.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return corsPreflightResponse()

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  const authHeader = req.headers.get('Authorization')

  const user = await requireUser(req, supabaseUrl, anonKey)
  if (!user?.id || !authHeader) return jsonResponse({ error: 'not_authenticated' }, 401)

  const body = (await req.json()) as { firm_id?: string; integration_id?: string }
  const firmId = body.firm_id?.trim()
  const integrationId = body.integration_id?.trim()
  if (!firmId || !integrationId) return jsonResponse({ error: 'invalid_request' }, 400)

  const admin = createClient(supabaseUrl, serviceKey)
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  })

  const { data: integration, error: intErr } = await admin
    .from('calendar_integrations')
    .select('id, firm_id, user_id, provider, status, selected_calendar_id, sync_enabled, sync_tasks, share_settings')
    .eq('id', integrationId)
    .eq('firm_id', firmId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (intErr || !integration) return jsonResponse({ error: 'integration_not_found' }, 404)
  if (integration.status !== 'connected') return jsonResponse({ error: 'integration_not_connected' }, 400)
  if (!integration.sync_enabled) return jsonResponse({ error: 'sync_disabled' }, 400)
  if (!integration.selected_calendar_id) return jsonResponse({ error: 'calendar_not_selected' }, 400)

  const { data: secret, error: secErr } = await admin
    .from('calendar_integration_secrets')
    .select('access_token, refresh_token, token_expires_at')
    .eq('integration_id', integrationId)
    .maybeSingle()

  if (secErr || !secret) return jsonResponse({ error: 'integration_tokens_missing' }, 500)

  let accessToken = secret.access_token
  const expires = secret.token_expires_at ? new Date(secret.token_expires_at).getTime() : 0
  if (expires && expires < Date.now() + 60_000 && secret.refresh_token) {
    const refreshed = await refreshAccessToken(integration.provider, secret.refresh_token)
    if (refreshed?.access_token) {
      accessToken = refreshed.access_token
      const newExp = refreshed.expires_in
        ? new Date(Date.now() + refreshed.expires_in * 1000).toISOString()
        : null
      await admin.from('calendar_integration_secrets').update({
        access_token: accessToken,
        token_expires_at: newExp,
      }).eq('integration_id', integrationId)
    }
  }

  const { data: firm } = await admin.from('firms').select('timezone').eq('id', firmId).maybeSingle()
  const timeZone = firm?.timezone ?? 'UTC'
  const share = (integration.share_settings ?? {}) as ShareSettings

  const { data: events, error: evErr } = await userClient
    .from('calendar_events')
    .select('id, title, description, kind, starts_at, ends_at, all_day, matter_id, updated_at')
    .eq('firm_id', firmId)

  if (evErr) return jsonResponse({ error: 'events_load_failed', detail: evErr.message }, 500)

  const matterIds = [...new Set((events ?? []).map((e) => e.matter_id).filter(Boolean))] as string[]
  const matterMap = new Map<string, string>()
  if (matterIds.length) {
    const { data: matters } = await userClient
      .from('matters')
      .select('id, reference_number')
      .in('id', matterIds)
    for (const m of matters ?? []) matterMap.set(m.id, m.reference_number)
  }

  const rows: SyncRow[] = (events ?? []).map((e) => ({
    source_type: 'event',
    source_id: e.id,
    title: e.title,
    description: e.description,
    kind: e.kind,
    starts_at: e.starts_at,
    ends_at: e.ends_at,
    all_day: e.all_day,
    matter_reference: e.matter_id ? (matterMap.get(e.matter_id) ?? null) : null,
    updated_at: e.updated_at,
  }))

  if (integration.sync_tasks) {
    const { data: tasks, error: tErr } = await userClient
      .from('tasks')
      .select('id, title, description, due_at, matter_id, updated_at, status')
      .eq('firm_id', firmId)
      .not('due_at', 'is', null)
      .neq('status', 'done')
      .neq('status', 'cancelled')

    if (!tErr && tasks) {
      const tMatterIds = [...new Set(tasks.map((t) => t.matter_id))]
      const tMap = new Map<string, string>()
      if (tMatterIds.length) {
        const { data: matters } = await userClient
          .from('matters')
          .select('id, reference_number')
          .in('id', tMatterIds)
        for (const m of matters ?? []) tMap.set(m.id, m.reference_number)
      }
      for (const t of tasks) {
        if (!t.due_at) continue
        rows.push({
          source_type: 'task',
          source_id: t.id,
          title: t.title,
          description: t.description,
          kind: 'task',
          starts_at: t.due_at,
          ends_at: null,
          all_day: true,
          matter_reference: tMap.get(t.matter_id) ?? null,
          updated_at: t.updated_at,
        })
      }
    }
  }

  const { data: mappings } = await admin
    .from('calendar_event_mappings')
    .select('source_type, source_id, external_event_id, external_etag, source_updated_at')
    .eq('integration_id', integrationId)

  const mappingByKey = new Map<string, (typeof mappings)[number]>()
  for (const m of mappings ?? []) {
    mappingByKey.set(`${m.source_type}:${m.source_id}`, m)
  }

  const activeKeys = new Set(rows.map((r) => `${r.source_type}:${r.source_id}`))

  let pushed = 0
  let updated = 0
  let removed = 0
  let failed = 0
  const calendarId = integration.selected_calendar_id
  const provider = integration.provider as 'google' | 'microsoft'

  for (const m of mappings ?? []) {
    const key = `${m.source_type}:${m.source_id}`
    if (activeKeys.has(key)) continue
    try {
      if (provider === 'google') {
        const res = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(m.external_event_id)}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${accessToken}` },
          },
        )
        if (!res.ok && res.status !== 404 && res.status !== 410) throw new Error(`delete_status_${res.status}`)
      } else {
        const res = await fetch(
          `https://graph.microsoft.com/v1.0/me/events/${encodeURIComponent(m.external_event_id)}`,
          { method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` } },
        )
        if (!res.ok && res.status !== 404) throw new Error(`delete_status_${res.status}`)
      }
      await admin
        .from('calendar_event_mappings')
        .delete()
        .eq('integration_id', integrationId)
        .eq('source_type', m.source_type)
        .eq('source_id', m.source_id)
      removed += 1
    } catch (err) {
      console.error('sync remove failed', key, err instanceof Error ? err.message : 'unknown')
      failed += 1
    }
  }

  for (const row of rows) {
    const key = `${row.source_type}:${row.source_id}`
    const existing = mappingByKey.get(key)
    const needsPush = !existing || new Date(row.updated_at) > new Date(existing.source_updated_at)

    if (!needsPush) continue

    try {
      if (provider === 'google') {
        const payload = toGoogleEvent(row, share, timeZone)
        if (existing) {
          const res = await fetch(
            `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(existing.external_event_id)}`,
            {
              method: 'PATCH',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(payload),
            },
          )
          if (!res.ok) throw new Error(await res.text())
          const data = (await res.json()) as { id?: string; etag?: string }
          await admin.from('calendar_event_mappings').update({
            external_etag: data.etag ?? null,
            last_pushed_at: new Date().toISOString(),
            source_updated_at: row.updated_at,
          }).eq('integration_id', integrationId).eq('source_type', row.source_type).eq('source_id', row.source_id)
          updated += 1
        } else {
          const res = await fetch(
            `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(payload),
            },
          )
          if (!res.ok) throw new Error(await res.text())
          const data = (await res.json()) as { id?: string; etag?: string }
          await admin.from('calendar_event_mappings').insert({
            firm_id: firmId,
            integration_id: integrationId,
            source_type: row.source_type,
            source_id: row.source_id,
            external_event_id: data.id,
            external_calendar_id: calendarId,
            external_etag: data.etag ?? null,
            last_pushed_at: new Date().toISOString(),
            source_updated_at: row.updated_at,
          })
          pushed += 1
        }
      } else {
        const payload = toMicrosoftEvent(row, share, timeZone)
        if (existing) {
          const res = await fetch(
            `https://graph.microsoft.com/v1.0/me/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(existing.external_event_id)}`,
            {
              method: 'PATCH',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(payload),
            },
          )
          if (!res.ok) throw new Error(await res.text())
          await admin.from('calendar_event_mappings').update({
            last_pushed_at: new Date().toISOString(),
            source_updated_at: row.updated_at,
          }).eq('integration_id', integrationId).eq('source_type', row.source_type).eq('source_id', row.source_id)
          updated += 1
        } else {
          const res = await fetch(
            `https://graph.microsoft.com/v1.0/me/calendars/${encodeURIComponent(calendarId)}/events`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(payload),
            },
          )
          if (!res.ok) throw new Error(await res.text())
          const data = (await res.json()) as { id?: string }
          await admin.from('calendar_event_mappings').insert({
            firm_id: firmId,
            integration_id: integrationId,
            source_type: row.source_type,
            source_id: row.source_id,
            external_event_id: data.id,
            external_calendar_id: calendarId,
            last_pushed_at: new Date().toISOString(),
            source_updated_at: row.updated_at,
          })
          pushed += 1
        }
      }
    } catch (err) {
      console.error('sync row failed', key, err instanceof Error ? err.message.slice(0, 200) : 'unknown')
      failed += 1
    }
  }

  const syncError = failed > 0 ? `${failed} item(s) could not sync` : null
  await admin
    .from('calendar_integrations')
    .update({
      last_sync_at: new Date().toISOString(),
      last_sync_error: syncError,
      status: failed > 0 && pushed + updated === 0 ? 'error' : 'connected',
    })
    .eq('id', integrationId)

  return jsonResponse({
    ok: failed === 0,
    pushed,
    updated,
    removed,
    failed,
    total: rows.length,
    last_sync_error: syncError,
  })
})