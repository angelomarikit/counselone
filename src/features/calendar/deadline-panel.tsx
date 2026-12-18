import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Gavel, Plus } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MatterSelect } from '@/components/ui/matter-select'
import { Select } from '@/components/ui/select'
import { EmptyState } from '@/components/layout/empty-state'
import { useFirm } from '@/features/firms/firm-provider'
import { enrichMatterRowsWithClientCompany, fetchMatterOptions } from '@/features/matters/matter-options'
import { formatMatterBrief } from '@/lib/matter-label'
import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'
import { cn, formatDateTime } from '@/lib/utils'

const KINDS = ['deadline', 'hearing', 'meeting', 'reminder', 'other'] as const

const KIND_LABEL: Record<string, string> = {
  deadline: 'Deadline',
  hearing: 'Hearing',
  meeting: 'Meeting',
  reminder: 'Reminder',
  other: 'Other',
}

type EventRow = {
  id: string
  title: string
  kind: string
  starts_at: string
  ends_at: string | null
  all_day: boolean
  matter_id: string | null
  matters?: { reference_number: string; title: string; clientCompanyName: string } | null
}

function kindAccent(kind: string) {
  switch (kind) {
    case 'hearing':
      return 'border-l-muted-gold bg-muted-gold/5'
    case 'deadline':
      return 'border-l-error/70 bg-error/[0.03]'
    case 'meeting':
      return 'border-l-slate-teal bg-slate-teal/5'
    default:
      return 'border-l-border bg-warm-ivory/30'
  }
}

function groupByDay(rows: EventRow[]) {
  const map = new Map<string, EventRow[]>()
  for (const e of rows) {
    const key = new Date(e.starts_at).toDateString()
    const list = map.get(key) ?? []
    list.push(e)
    map.set(key, list)
  }
  return [...map.entries()].sort(([a], [b]) => new Date(a).getTime() - new Date(b).getTime())
}

export function DeadlinePanel({
  firmId,
  matterId,
  title = 'Upcoming',
  showMatterColumn = true,
  kinds = KINDS,
}: {
  firmId: string
  matterId?: string
  title?: string
  showMatterColumn?: boolean
  kinds?: readonly string[]
}) {
  const queryClient = useQueryClient()
  const { hasPermission } = useFirm()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({
    title: '',
    kind: 'deadline' as (typeof KINDS)[number],
    starts_at: '',
    matter_id: matterId ?? '',
  })

  const mattersQuery = useQuery({
    queryKey: ['calendar-matter-options', firmId],
    enabled: hasPermission('calendar.create') && !matterId && hasPermission('matter.read'),
    queryFn: () => fetchMatterOptions(firmId, 100),
  })

  const eventsQuery = useQuery({
    queryKey: ['calendar-events', firmId, matterId, kinds.join(',')],
    enabled: hasPermission('calendar.read'),
    queryFn: async () => {
      let q = supabase
        .from('calendar_events')
        .select('id, title, kind, starts_at, ends_at, all_day, matter_id')
        .eq('firm_id', firmId)
        .order('starts_at', { ascending: true })
      if (matterId) q = q.eq('matter_id', matterId)
      if (kinds.length === 1) q = q.eq('kind', kinds[0] as Database['public']['Tables']['calendar_events']['Row']['kind'])
      const { data, error: qErr } = await q
      if (qErr) throw qErr
      const raw = data ?? []
      const matterIds = [...new Set(raw.map((e) => e.matter_id).filter(Boolean) as string[])]
      const matterMap = new Map<string, { reference_number: string; title: string; clientCompanyName: string }>()
      if (matterIds.length) {
        const { data: matters } = await supabase
          .from('matters')
          .select('id, reference_number, title, client_contact_id')
          .in('id', matterIds)
        const enriched = await enrichMatterRowsWithClientCompany(firmId, (matters ?? []) as {
          id: string
          reference_number: string
          title: string
          client_contact_id: string | null
        }[])
        for (const m of enriched) {
          matterMap.set(m.id, {
            reference_number: m.reference_number,
            title: m.title,
            clientCompanyName: m.clientCompanyName,
          })
        }
      }
      return raw.map((e) => ({
        ...e,
        matters: e.matter_id ? (matterMap.get(e.matter_id) ?? null) : null,
      })) as EventRow[]
    },
  })

  const grouped = useMemo(() => groupByDay(eventsQuery.data ?? []), [eventsQuery.data])
  const upcomingCount = eventsQuery.data?.length ?? 0

  const createEvent = async () => {
    if (!form.title.trim() || !form.starts_at) {
      setError('Title and date/time are required.')
      return
    }
    const mId = matterId ?? (form.matter_id || null)
    setBusy(true)
    setError(null)
    const { error: cErr } = await supabase.rpc('create_calendar_event', {
      p_firm_id: firmId,
      p_title: form.title.trim(),
      p_starts_at: new Date(form.starts_at).toISOString(),
      p_matter_id: mId,
      p_kind: form.kind,
    })
    setBusy(false)
    if (cErr) setError(cErr.message)
    else {
      setForm({ title: '', kind: 'deadline', starts_at: '', matter_id: matterId ?? '' })
      await queryClient.invalidateQueries({ queryKey: ['calendar-events', firmId] })
    }
  }

  if (!hasPermission('calendar.read')) {
    return <Alert variant="warning">You do not have permission to view calendar events.</Alert>
  }

  return (
    <div className="panel-shell">
      {error ? <Alert variant="error">{error}</Alert> : null}
      {eventsQuery.error ? (
        <Alert variant="error">
          {(eventsQuery.error as Error).message.includes('schema')
            ? 'Apply migration 20251130000001_phase4_tasks_calendar.sql in Supabase.'
            : (eventsQuery.error as Error).message}
        </Alert>
      ) : null}

      <div
        className={cn(
          'grid gap-6 lg:items-start',
          hasPermission('calendar.create') ? 'lg:grid-cols-[minmax(300px,380px)_1fr]' : 'lg:grid-cols-1',
        )}
      >
        {hasPermission('calendar.create') ? (
          <Card className="lg:sticky lg:top-24">
            <CardHeader className="border-b border-border/60 pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-teal/10 text-slate-teal">
                  <Plus className="h-4 w-4" />
                </span>
                Schedule event
              </CardTitle>
              <p className="mt-1 text-xs text-muted">Deadlines and hearings tied to matters or firm-wide.</p>
            </CardHeader>
            <CardContent className="space-y-4 pt-5">
              {!matterId ? (
                <div>
                  <Label>Matter</Label>
                  <MatterSelect
                    matters={mattersQuery.data ?? []}
                    value={form.matter_id}
                    placeholder="Firm-wide"
                    onChange={(matterId) => setForm((s) => ({ ...s, matter_id: matterId }))}
                  />
                </div>
              ) : null}
              <div>
                <Label>Title</Label>
                <Input
                  placeholder="e.g. Motion filing deadline"
                  value={form.title}
                  onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <div>
                  <Label>Type</Label>
                  <Select
                    value={form.kind}
                    onChange={(e) => setForm((s) => ({ ...s, kind: e.target.value as (typeof KINDS)[number] }))}
                  >
                    {KINDS.filter((k) => kinds.includes(k)).map((k) => (
                      <option key={k} value={k}>
                        {KIND_LABEL[k] ?? k}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label>Date & time</Label>
                  <Input
                    type="datetime-local"
                    value={form.starts_at}
                    onChange={(e) => setForm((s) => ({ ...s, starts_at: e.target.value }))}
                  />
                </div>
              </div>
              <Button type="button" className="w-full" loading={busy} onClick={() => void createEvent()}>
                <Plus className="h-4 w-4" /> Add to calendar
              </Button>
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="h-5 w-5 text-slate-teal" />
              {title}
            </CardTitle>
            {upcomingCount > 0 ? (
              <Badge className="border-slate-teal/30 bg-slate-teal/10 text-slate-teal">{upcomingCount} scheduled</Badge>
            ) : null}
          </CardHeader>
          <CardContent className="pt-4">
            {eventsQuery.isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-16 animate-pulse rounded-lg bg-warm-ivory" />
                ))}
              </div>
            ) : !grouped.length ? (
              <EmptyState
                icon={CalendarDays}
                title="No events on the calendar"
                description="Schedule a deadline or hearing using the form beside this list."
              />
            ) : (
              <div className="space-y-6">
                {grouped.map(([day, events]) => (
                  <div key={day}>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{day}</p>
                    <ul className="space-y-2">
                      {events.map((e) => {
                        const past = new Date(e.starts_at) < new Date()
                        return (
                          <li
                            key={e.id}
                            className={cn(
                              'list-row-hover flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border/60 border-l-4 py-3 pl-4 pr-3',
                              kindAccent(e.kind),
                            )}
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-midnight-navy">{e.title}</p>
                              <p className="mt-0.5 text-xs text-muted">
                                {formatDateTime(e.starts_at)}
                                {showMatterColumn && e.matters ? (
                                  <span> · {formatMatterBrief(e.matters)}</span>
                                ) : !e.matter_id ? (
                                  <span> · Firm-wide</span>
                                ) : null}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {e.kind === 'hearing' ? <Gavel className="h-3.5 w-3.5 text-muted-gold" /> : null}
                              <Badge className="capitalize">{KIND_LABEL[e.kind] ?? e.kind}</Badge>
                              {past && e.kind === 'deadline' ? (
                                <Badge className="border-muted-gold/50 bg-muted-gold/10 text-warning">Past</Badge>
                              ) : null}
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}