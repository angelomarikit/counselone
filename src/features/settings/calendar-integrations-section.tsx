import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Calendar, Cloud, Link2, RefreshCw, Unplug } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { useFirm } from '@/features/firms/firm-provider'
import {
  calendarOAuthCallbackUrl,
  isCalendarOAuthConfiguredError,
  runCalendarSync,
  startCalendarOAuth,
  type CalendarProvider,
} from '@/lib/calendar-integration'
import { formatUserError } from '@/lib/user-messages'
import { supabase } from '@/lib/supabase'
import { cn, formatDateTime } from '@/lib/utils'

type IntegrationRow = {
  id: string
  firm_id: string
  provider: CalendarProvider
  account_email: string | null
  status: string
  selected_calendar_id: string | null
  selected_calendar_name: string | null
  available_calendars: { id: string; name: string; primary?: boolean }[]
  sync_enabled: boolean
  sync_tasks: boolean
  share_settings: {
    title_mode?: 'generic' | 'full'
    include_description?: boolean
    include_matter_ref?: boolean
  }
  last_sync_at: string | null
  last_sync_error: string | null
}

const PROVIDERS: { id: CalendarProvider; label: string; hint: string }[] = [
  { id: 'google', label: 'Google Calendar', hint: 'Google Workspace or personal Google accounts' },
  { id: 'microsoft', label: 'Microsoft Outlook', hint: 'Microsoft 365 or Outlook.com' },
]

export function CalendarIntegrationsSection({ firmId }: { firmId: string }) {
  const oauthCallbackUrl = calendarOAuthCallbackUrl()
  const queryClient = useQueryClient()
  const { hasPermission } = useFirm()
  const [searchParams, setSearchParams] = useSearchParams()
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busyProvider, setBusyProvider] = useState<CalendarProvider | null>(null)
  const [syncingId, setSyncingId] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)

  const canManage = hasPermission('calendar.read')

  const integrationsQuery = useQuery({
    queryKey: ['calendar-integrations', firmId],
    enabled: canManage,
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('calendar_integrations')
        .select(
          'id, firm_id, provider, account_email, status, selected_calendar_id, selected_calendar_name, available_calendars, sync_enabled, sync_tasks, share_settings, last_sync_at, last_sync_error',
        )
        .eq('firm_id', firmId)
        .order('provider')
      if (qErr) throw qErr
      return (data ?? []) as IntegrationRow[]
    },
  })

  const byProvider = useMemo(() => {
    const map = new Map<CalendarProvider, IntegrationRow>()
    for (const row of integrationsQuery.data ?? []) {
      map.set(row.provider, row)
    }
    return map
  }, [integrationsQuery.data])

  useEffect(() => {
    const status = searchParams.get('calendar')
    if (status === 'connected') {
      setInfo('Calendar account connected. Choose a target calendar and run a manual sync when ready.')
      void queryClient.invalidateQueries({ queryKey: ['calendar-integrations', firmId] })
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev)
        next.delete('calendar')
        next.delete('provider')
        return next
      })
    } else if (status === 'error') {
      const reason = searchParams.get('reason') ?? 'connection_failed'
      setError(formatUserError(reason, 'Could not complete calendar authorization.'))
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev)
        next.delete('calendar')
        next.delete('reason')
        return next
      })
    }
  }, [firmId, queryClient, searchParams, setSearchParams])

  if (!canManage) {
    return (
      <Alert variant="info">
        Calendar integrations require <strong>calendar.read</strong> permission.
      </Alert>
    )
  }

  const connect = async (provider: CalendarProvider) => {
    setBusyProvider(provider)
    setError(null)
    try {
      const url = await startCalendarOAuth(firmId, provider)
      window.location.assign(url)
    } catch (err) {
      const code = err instanceof Error ? err.message : String(err)
      if (isCalendarOAuthConfiguredError(code)) {
        setError(
          'Calendar OAuth is not configured on the server yet. Add provider client IDs and deploy Supabase Edge Functions before connecting.',
        )
      } else {
        setError(formatUserError(err, 'Could not start calendar authorization.'))
      }
    } finally {
      setBusyProvider(null)
    }
  }

  const saveSettings = async (
    row: IntegrationRow,
    patch: Partial<IntegrationRow['share_settings']> & { selected_calendar_id?: string; sync_enabled?: boolean; sync_tasks?: boolean },
  ) => {
    setSavingId(row.id)
    setError(null)
    const share = {
      title_mode: patch.title_mode ?? row.share_settings?.title_mode ?? 'generic',
      include_description: patch.include_description ?? row.share_settings?.include_description ?? false,
      include_matter_ref: patch.include_matter_ref ?? row.share_settings?.include_matter_ref ?? false,
    }
    const { error: rpcErr } = await supabase.rpc('update_calendar_integration_settings', {
      p_firm_id: firmId,
      p_integration_id: row.id,
      p_selected_calendar_id: patch.selected_calendar_id ?? undefined,
      p_sync_enabled: patch.sync_enabled ?? undefined,
      p_sync_tasks: patch.sync_tasks ?? undefined,
      p_share_settings: share,
    })
    setSavingId(null)
    if (rpcErr) setError(formatUserError(rpcErr, 'Could not save integration settings.'))
    else await queryClient.invalidateQueries({ queryKey: ['calendar-integrations', firmId] })
  }

  const syncNow = async (row: IntegrationRow) => {
    setSyncingId(row.id)
    setError(null)
    setInfo(null)
    try {
      const result = await runCalendarSync(firmId, row.id)
      setInfo(
        result.ok
          ? `Sync complete — ${result.pushed ?? 0} new, ${result.updated ?? 0} updated.`
          : `Sync finished with errors (${result.failed ?? 0} failed).`,
      )
      await queryClient.invalidateQueries({ queryKey: ['calendar-integrations', firmId] })
    } catch (err) {
      setError(formatUserError(err, 'Synchronization failed.'))
    } finally {
      setSyncingId(null)
    }
  }

  const disconnect = async (row: IntegrationRow) => {
    if (!window.confirm(`Disconnect ${row.account_email ?? row.provider}? External events already created will remain in your provider calendar.`)) {
      return
    }
    setError(null)
    const { error: rpcErr } = await supabase.rpc('disconnect_calendar_integration', {
      p_firm_id: firmId,
      p_integration_id: row.id,
    })
    if (rpcErr) setError(formatUserError(rpcErr, 'Could not disconnect.'))
    else await queryClient.invalidateQueries({ queryKey: ['calendar-integrations', firmId] })
  }

  return (
    <section id="calendar-integrations" className="ledger-frame overflow-hidden scroll-mt-20">
      <div className="ledger-frame__bar flex flex-wrap items-center justify-between gap-2">
        <span className="font-display text-base font-semibold">Calendar integrations</span>
        <Badge className="border-slate-teal/30 bg-slate-teal/10 font-normal">Phase C — outbound sync</Badge>
      </div>
      <div className="space-y-4 p-5">
        <p className="text-sm text-muted">
          Connect your own Google or Microsoft calendar. CounselOne remains the source of truth — sync pushes events you can
          access in this workspace to your selected external calendar. Tokens stay on the server and are never stored in the
          browser.
        </p>

        {oauthCallbackUrl ? (
          <Alert variant="info">
            <p className="text-sm">
              If Google shows <strong>redirect_uri_mismatch</strong>, add this exact URL under Google Cloud → Credentials →
              your OAuth client → <strong>Authorized redirect URIs</strong> (and set the same value as Supabase secret{' '}
              <code className="text-xs">CALENDAR_OAUTH_REDIRECT_URI</code>):
            </p>
            <p className="mt-2 break-all rounded-md border border-border/80 bg-surface px-2 py-1.5 font-mono text-xs text-midnight-navy">
              {oauthCallbackUrl}
            </p>
            <p className="mt-2 text-xs text-muted">
              Do not use your Vercel site URL here — only this Supabase callback. After Google signs in, you are redirected back
              to CounselOne via <code className="text-xs">APP_BASE_URL</code> on the server.
            </p>
          </Alert>
        ) : null}

        {error ? <Alert variant="error">{error}</Alert> : null}
        {info ? <Alert variant="success">{info}</Alert> : null}
        {integrationsQuery.error ? (
          <Alert variant="warning">
            {formatUserError(integrationsQuery.error, 'Could not load integrations. Apply migration 20251210000001.')}
          </Alert>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-2">
          {PROVIDERS.map((p) => {
            const row = byProvider.get(p.id)
            const connected = row?.status === 'connected'
            return (
              <div
                key={p.id}
                className={cn(
                  'rounded-[var(--radius-panel)] border border-border/80 bg-warm-ivory/30 p-4',
                  connected && 'border-slate-teal/40',
                )}
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-midnight-navy/10 text-midnight-navy">
                    {p.id === 'google' ? <Calendar className="h-5 w-5" /> : <Cloud className="h-5 w-5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-midnight-navy">{p.label}</p>
                    <p className="text-xs text-muted">{p.hint}</p>
                    {row ? (
                      <div className="mt-3 space-y-3">
                        <StatusLine row={row} />
                        {connected ? (
                          <>
                            <Field label="Target calendar">
                              <Select
                                value={row.selected_calendar_id ?? ''}
                                onChange={(e) => void saveSettings(row, { selected_calendar_id: e.target.value })}
                                disabled={savingId === row.id}
                              >
                                <option value="">Select calendar…</option>
                                {(row.available_calendars ?? []).map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                    {c.primary ? ' (default)' : ''}
                                  </option>
                                ))}
                              </Select>
                            </Field>
                            <PrivacySettings row={row} disabled={savingId === row.id} onChange={(share) => void saveSettings(row, share)} />
                            <label className="flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                checked={row.sync_enabled}
                                onChange={(e) => void saveSettings(row, { sync_enabled: e.target.checked })}
                                disabled={savingId === row.id}
                              />
                              Enable synchronization
                            </label>
                            <label className="flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                checked={row.sync_tasks}
                                onChange={(e) => void saveSettings(row, { sync_tasks: e.target.checked })}
                                disabled={savingId === row.id}
                              />
                              Include scheduled tasks (due dates)
                            </label>
                            <div className="flex flex-wrap gap-2 pt-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                loading={syncingId === row.id}
                                onClick={() => void syncNow(row)}
                              >
                                <RefreshCw className="h-4 w-4" /> Sync now
                              </Button>
                              <Button type="button" size="sm" variant="ghost" onClick={() => void disconnect(row)}>
                                <Unplug className="h-4 w-4" /> Disconnect
                              </Button>
                            </div>
                          </>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            loading={busyProvider === p.id}
                            onClick={() => void connect(p.id)}
                          >
                            <Link2 className="h-4 w-4" /> Connect
                          </Button>
                        )}
                      </div>
                    ) : (
                      <Button
                        type="button"
                        className="mt-3"
                        size="sm"
                        loading={busyProvider === p.id}
                        onClick={() => void connect(p.id)}
                      >
                        <Link2 className="h-4 w-4" /> Connect {p.label}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function StatusLine({ row }: { row: IntegrationRow }) {
  return (
    <div className="space-y-1 text-xs text-muted">
      <p>
        Status:{' '}
        <Badge className="capitalize">
          {row.status.replaceAll('_', ' ')}
        </Badge>
      </p>
      {row.account_email ? <p>Account: {row.account_email}</p> : null}
      {row.last_sync_at ? <p>Last sync: {formatDateTime(row.last_sync_at)}</p> : <p>Not synced yet</p>}
      {row.last_sync_error ? <p className="text-amber-800">{row.last_sync_error}</p> : null}
    </div>
  )
}

function PrivacySettings({
  row,
  disabled,
  onChange,
}: {
  row: IntegrationRow
  disabled: boolean
  onChange: (share: IntegrationRow['share_settings']) => void
}) {
  const share = row.share_settings ?? {}
  return (
    <div className="rounded-lg border border-border/70 bg-surface/80 p-3 text-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">External sharing</p>
      <p className="mt-1 text-xs text-muted">Matter titles and descriptions are hidden by default on external calendars.</p>
      <Field label="Event title on external calendar" className="mt-2">
        <Select
          value={share.title_mode ?? 'generic'}
          disabled={disabled}
          onChange={(e) => onChange({ ...share, title_mode: e.target.value as 'generic' | 'full' })}
        >
          <option value="generic">Generic labels (recommended)</option>
          <option value="full">Use CounselOne titles</option>
        </Select>
      </Field>
      <label className="mt-2 flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          disabled={disabled}
          checked={Boolean(share.include_matter_ref)}
          onChange={(e) => onChange({ ...share, include_matter_ref: e.target.checked })}
        />
        Include matter number when using full titles
      </label>
      <label className="mt-1 flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          disabled={disabled}
          checked={Boolean(share.include_description)}
          onChange={(e) => onChange({ ...share, include_description: e.target.checked })}
        />
        Include event description
      </label>
    </div>
  )
}

function Field({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  )
}