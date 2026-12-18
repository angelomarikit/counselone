import { useMemo, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  FileText,
  Gavel,
  HelpCircle,
  Plus,
  TriangleAlert,
  Upload,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { EmptyState } from '@/components/layout/empty-state'
import { SaveSuccessModal } from '@/components/ui/save-success-modal'
import { SAVE_SUCCESS, formatUserError } from '@/lib/user-messages'
import { useFirm } from '@/features/firms/firm-provider'
import { useFirmMemberOptions } from '@/features/tasks/use-firm-member-options'
import {
  addMonths,
  buildMonthGrid,
  downloadTextFile,
  eventUrgency,
  monthLabel,
  sameCalendarDay,
  startOfDay,
  taskUrgency,
  toIcsDate,
  type CalendarTab,
  type CalendarUrgency,
  type CalendarView,
} from '@/features/calendar/legal-calendar-utils'
import { MatterSelect } from '@/components/ui/matter-select'
import { enrichMatterRowsWithClientCompany, fetchMatterOptions } from '@/features/matters/matter-options'
import { formatMatterLabel } from '@/lib/matter-label'
import { supabase } from '@/lib/supabase'
import { cn, formatDateTime } from '@/lib/utils'
import type { Database } from '@/types/database'

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const EVENT_KINDS = ['deadline', 'hearing', 'meeting', 'reminder', 'other'] as const
const KIND_LABEL: Record<string, string> = {
  deadline: 'Filing deadline',
  hearing: 'Court date',
  meeting: 'Meeting',
  reminder: 'Reminder',
  other: 'Other',
  task: 'Task',
}

type CalendarEventRow = {
  id: string
  source: 'event'
  title: string
  kind: string
  starts_at: string
  all_day: boolean
  matter_id: string | null
  matter_label: string | null
  client_contact_id: string | null
  client_label: string | null
  team_labels: string[]
}

type TaskRow = {
  id: string
  source: 'task'
  title: string
  kind: 'task'
  starts_at: string
  all_day: boolean
  matter_id: string
  matter_label: string | null
  priority: string
}

type Item = CalendarEventRow | TaskRow

function tabKinds(tab: CalendarTab): readonly string[] | 'tasks' {
  switch (tab) {
    case 'court':
      return ['hearing']
    case 'filing':
      return ['deadline']
    case 'tasks':
      return 'tasks'
    default:
      return EVENT_KINDS
  }
}

function itemUrgency(item: Item): CalendarUrgency {
  if (item.source === 'task') return taskUrgency(item.starts_at, item.priority)
  return eventUrgency(item.starts_at, item.kind)
}

function matchesUrgencyFilter(item: Item, filter: string) {
  if (filter === 'all') return true
  return itemUrgency(item) === filter
}

function itemMetaExtra(item: Item): string {
  if (item.source !== 'event') return ''
  const parts: string[] = []
  if (item.client_label) parts.push(`Client: ${item.client_label}`)
  if (item.team_labels.length) parts.push(`Team: ${item.team_labels.join(', ')}`)
  return parts.length ? ` · ${parts.join(' · ')}` : ''
}

function subscribeCalendarDay(onStoreChange: () => void) {
  const id = window.setInterval(onStoreChange, 60_000)
  return () => window.clearInterval(id)
}

function readCalendarDay() {
  return startOfDay(new Date()).getTime()
}

export function LegalCalendarPanel({ firmId }: { firmId: string }) {
  const queryClient = useQueryClient()
  const { hasPermission } = useFirm()
  const [tab, setTab] = useState<CalendarTab>('all')
  const [view, setView] = useState<CalendarView>('month')
  const [monthCursor, setMonthCursor] = useState(() => startOfDay(new Date()))
  const [selectedDay, setSelectedDay] = useState(() => startOfDay(new Date()))
  const [matterFilter, setMatterFilter] = useState('')
  const [clientFilter, setClientFilter] = useState('')
  const [urgencyFilter, setUrgencyFilter] = useState('all')
  const [showTour, setShowTour] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<{ title: string; message: string } | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({
    title: '',
    kind: 'deadline' as (typeof EVENT_KINDS)[number],
    starts_at: '',
    matter_id: '',
    client_contact_id: '',
    assignee_user_ids: [] as string[],
  })

  const teamQuery = useFirmMemberOptions(firmId)

  const contactsQuery = useQuery({
    queryKey: ['calendar-contact-options', firmId],
    enabled: hasPermission('calendar.read'),
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('contacts')
        .select('id, display_name, is_client')
        .eq('firm_id', firmId)
        .is('archived_at', null)
        .order('display_name')
      if (qErr) throw qErr
      return data ?? []
    },
  })

  const mattersQuery = useQuery({
    queryKey: ['calendar-matter-options', firmId],
    enabled: hasPermission('calendar.read'),
    queryFn: () => fetchMatterOptions(firmId, 200),
  })

  const addFormClientMattersQuery = useQuery({
    queryKey: ['calendar-add-form-matters', firmId, form.client_contact_id],
    enabled: Boolean(showAdd && form.client_contact_id),
    queryFn: async () => {
      const contact = form.client_contact_id
      const { data: primary, error: pErr } = await supabase
        .from('matters')
        .select('id, reference_number, title, client_contact_id')
        .eq('firm_id', firmId)
        .eq('client_contact_id', contact)
        .order('reference_number')
      if (pErr) throw pErr
      const { data: partyRows, error: mpErr } = await supabase
        .from('matter_parties')
        .select('matter_id')
        .eq('firm_id', firmId)
        .eq('contact_id', contact)
        .eq('party_role', 'client')
      if (mpErr) throw mpErr
      const map = new Map<
        string,
        { id: string; reference_number: string; title: string; client_contact_id: string | null }
      >()
      for (const m of primary ?? []) map.set(m.id, m)
      const extraIds = (partyRows ?? []).map((r) => r.matter_id).filter((id) => !map.has(id))
      if (extraIds.length) {
        const { data: partyMatters, error: pmErr } = await supabase
          .from('matters')
          .select('id, reference_number, title, client_contact_id')
          .eq('firm_id', firmId)
          .in('id', extraIds)
        if (pmErr) throw pmErr
        for (const m of partyMatters ?? []) map.set(m.id, m)
      }
      const enriched = await enrichMatterRowsWithClientCompany(firmId, [...map.values()])
      return enriched.sort((a, b) => a.reference_number.localeCompare(b.reference_number))
    },
  })

  const mattersForAddForm = useMemo(() => {
    if (!form.client_contact_id) return mattersQuery.data ?? []
    return (addFormClientMattersQuery.data ?? []).map((m) => ({
      id: m.id,
      reference_number: m.reference_number,
      title: m.title,
      client_contact_id: m.client_contact_id,
      clientCompanyName: m.clientCompanyName,
    }))
  }, [form.client_contact_id, mattersQuery.data, addFormClientMattersQuery.data])

  const matterLabelMap = useMemo(() => {
    const m = new Map<string, string>()
    for (const row of mattersQuery.data ?? []) {
      m.set(row.id, formatMatterLabel(row))
    }
    return m
  }, [mattersQuery.data])

  const matterClientMap = useMemo(() => {
    const m = new Map<string, string | null>()
    for (const row of mattersQuery.data ?? []) {
      m.set(row.id, row.client_contact_id ?? null)
    }
    return m
  }, [mattersQuery.data])

  const clientLabelMap = useMemo(() => {
    const m = new Map<string, string>()
    for (const row of contactsQuery.data ?? []) {
      m.set(row.id, row.display_name)
    }
    return m
  }, [contactsQuery.data])

  const eventsQuery = useQuery({
    queryKey: ['legal-calendar-events', firmId],
    enabled: hasPermission('calendar.read'),
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('calendar_events')
        .select('id, title, kind, starts_at, all_day, matter_id, client_contact_id')
        .eq('firm_id', firmId)
        .order('starts_at', { ascending: true })
      if (qErr) throw qErr
      return data ?? []
    },
  })

  const assigneesQuery = useQuery({
    queryKey: ['calendar-event-assignees', firmId],
    enabled: hasPermission('calendar.read'),
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('calendar_event_assignees')
        .select('calendar_event_id, user_id')
        .eq('firm_id', firmId)
      if (qErr) throw qErr
      return data ?? []
    },
  })

  const tasksQuery = useQuery({
    queryKey: ['legal-calendar-tasks', firmId],
    enabled: hasPermission('task.read'),
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('tasks')
        .select('id, title, due_at, matter_id, priority, status')
        .eq('firm_id', firmId)
        .not('due_at', 'is', null)
        .order('due_at', { ascending: true })
      if (qErr) throw qErr
      return (data ?? []).filter((t) => t.due_at && t.status !== 'done' && t.status !== 'cancelled')
    },
  })

  const eventTeamMap = useMemo(() => {
    const memberLabel = new Map((teamQuery.data ?? []).map((m) => [m.id, m.label]))
    const map = new Map<string, string[]>()
    for (const row of assigneesQuery.data ?? []) {
      const label = memberLabel.get(row.user_id)
      if (!label) continue
      const list = map.get(row.calendar_event_id) ?? []
      list.push(label)
      map.set(row.calendar_event_id, list)
    }
    return map
  }, [assigneesQuery.data, teamQuery.data])

  const eventRows: CalendarEventRow[] = useMemo(
    () =>
      (eventsQuery.data ?? []).map((e) => {
        const clientId =
          e.client_contact_id ?? (e.matter_id ? (matterClientMap.get(e.matter_id) ?? null) : null)
        return {
          id: e.id,
          source: 'event' as const,
          title: e.title,
          kind: e.kind,
          starts_at: e.starts_at,
          all_day: e.all_day,
          matter_id: e.matter_id,
          matter_label: e.matter_id ? (matterLabelMap.get(e.matter_id) ?? null) : null,
          client_contact_id: clientId,
          client_label: clientId ? (clientLabelMap.get(clientId) ?? null) : null,
          team_labels: eventTeamMap.get(e.id) ?? [],
        }
      }),
    [eventsQuery.data, matterLabelMap, matterClientMap, clientLabelMap, eventTeamMap],
  )

  const taskRows: TaskRow[] = useMemo(
    () =>
      (tasksQuery.data ?? []).map((t) => ({
        id: t.id,
        source: 'task' as const,
        title: t.title,
        kind: 'task' as const,
        starts_at: t.due_at as string,
        all_day: true,
        matter_id: t.matter_id,
        matter_label: matterLabelMap.get(t.matter_id) ?? null,
        priority: t.priority,
      })),
    [tasksQuery.data, matterLabelMap],
  )

  const allItems = useMemo(() => {
    const kinds = tabKinds(tab)
    const events = eventRows
    const tasks = taskRows
    let items: Item[] = []
    if (kinds === 'tasks') items = tasks
    else {
      const set = new Set(kinds)
      items = events.filter((e) => set.has(e.kind as (typeof EVENT_KINDS)[number]))
      if (tab === 'all') items = [...items, ...tasks]
    }
    if (matterFilter) items = items.filter((i) => i.matter_id === matterFilter)
    if (clientFilter) {
      items = items.filter((i) => {
        if (i.source === 'event') return i.client_contact_id === clientFilter
        return matterClientMap.get(i.matter_id) === clientFilter
      })
    }
    items = items.filter((i) => matchesUrgencyFilter(i, urgencyFilter))
    return items.sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime())
  }, [eventRows, taskRows, tab, matterFilter, clientFilter, urgencyFilter, matterClientMap])

  const itemsByDay = useMemo(() => {
    const map = new Map<string, Item[]>()
    for (const item of allItems) {
      const key = startOfDay(new Date(item.starts_at)).toDateString()
      const list = map.get(key) ?? []
      list.push(item)
      map.set(key, list)
    }
    return map
  }, [allItems])

  const monthGrid = useMemo(() => buildMonthGrid(monthCursor), [monthCursor])
  const todayMs = useSyncExternalStore(subscribeCalendarDay, readCalendarDay, readCalendarDay)
  const today = useMemo(() => new Date(todayMs), [todayMs])

  const selectedDayItems = useMemo(() => {
    const key = selectedDay.toDateString()
    return itemsByDay.get(key) ?? []
  }, [itemsByDay, selectedDay])

  const upcomingCritical = useMemo(() => {
    const now = todayMs
    return allItems
      .filter((i) => {
        const t = startOfDay(new Date(i.starts_at)).getTime()
        const u = itemUrgency(i)
        return t >= now && (u === 'critical' || i.kind === 'hearing' || i.kind === 'deadline')
      })
      .slice(0, 8)
  }, [allItems, todayMs])

  const listViewRows = useMemo(() => {
    if (view === 'day') {
      return selectedDayItems
    }
    if (view === 'week') {
      const start = new Date(selectedDay)
      start.setDate(start.getDate() - start.getDay())
      const end = new Date(start)
      end.setDate(end.getDate() + 6)
      return allItems.filter((i) => {
        const d = startOfDay(new Date(i.starts_at))
        return d >= start && d <= end
      })
    }
    return allItems
  }, [view, allItems, selectedDay, selectedDayItems])

  const createEvent = async () => {
    if (!form.title.trim() || !form.starts_at) {
      setError('Title and date/time are required.')
      return
    }
    setBusy(true)
    setError(null)
    const { error: cErr } = await supabase.rpc('create_calendar_event', {
      p_firm_id: firmId,
      p_title: form.title.trim(),
      p_starts_at: new Date(form.starts_at).toISOString(),
      p_matter_id: form.matter_id || null,
      p_client_contact_id: form.client_contact_id || null,
      p_assignee_user_ids: form.assignee_user_ids,
      p_kind: form.kind as Database['public']['Tables']['calendar_events']['Row']['kind'],
    })
    setBusy(false)
    if (cErr) setError(formatUserError(cErr, 'Could not save this event. Please try again.'))
    else {
      setSuccess(SAVE_SUCCESS.calendarEvent)
      setForm({ title: '', kind: 'deadline', starts_at: '', matter_id: '', client_contact_id: '', assignee_user_ids: [] })
      setShowAdd(false)
      await queryClient.invalidateQueries({ queryKey: ['legal-calendar-events', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['calendar-event-assignees', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['calendar-events', firmId] })
    }
  }

  const toggleAssignee = (userId: string) => {
    setForm((s) => {
      const has = s.assignee_user_ids.includes(userId)
      return {
        ...s,
        assignee_user_ids: has ? s.assignee_user_ids.filter((id) => id !== userId) : [...s.assignee_user_ids, userId],
      }
    })
  }

  const onMatterPick = (matterId: string) => {
    const clientFromMatter = matterId ? matterClientMap.get(matterId) : null
    setForm((s) => ({
      ...s,
      matter_id: matterId,
      client_contact_id: clientFromMatter ?? s.client_contact_id,
    }))
  }

  const exportCsv = () => {
    const header = ['title', 'type', 'starts_at', 'matter']
    const lines = allItems.map((i) =>
      [i.title, KIND_LABEL[i.kind] ?? i.kind, i.starts_at, i.matter_label ?? ''].map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','),
    )
    downloadTextFile('legal-calendar.csv', [header.join(','), ...lines].join('\n'), 'text/csv;charset=utf-8')
  }

  const exportIcs = () => {
    const body = allItems
      .map((i) => {
        const uid = `${i.source}-${i.id}@counselone`
        const dt = toIcsDate(i.starts_at, i.all_day)
        return [
          'BEGIN:VEVENT',
          `UID:${uid}`,
          `DTSTAMP:${toIcsDate(new Date().toISOString(), false)}`,
          i.all_day ? `DTSTART;VALUE=DATE:${dt}` : `DTSTART:${dt}`,
          `SUMMARY:${i.title.replace(/[,;\\]/g, ' ')}`,
          'END:VEVENT',
        ].join('\r\n')
      })
      .join('\r\n')
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CounselOne//Legal Calendar//EN', body, 'END:VCALENDAR'].join('\r\n')
    downloadTextFile('legal-calendar.ics', ics, 'text/calendar;charset=utf-8')
  }

  if (!hasPermission('calendar.read')) {
    return <Alert variant="warning">You do not have permission to view the legal calendar.</Alert>
  }

  const tabs: { id: CalendarTab; label: string; icon: typeof Gavel }[] = [
    { id: 'all', label: 'All deadlines', icon: FileText },
    { id: 'court', label: 'Court dates', icon: Gavel },
    { id: 'filing', label: 'Filing deadlines', icon: FileText },
    { id: 'tasks', label: 'Tasks & reminders', icon: Bell },
  ]

  return (
    <div className="space-y-4">
      <SaveSuccessModal
        open={Boolean(success)}
        title={success?.title ?? ''}
        message={success?.message}
        onClose={() => setSuccess(null)}
      />
      <div className="calendar-hero">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-gold/90">Firm workspace</p>
            <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-[#f4f2ed]">Legal Calendar</h2>
            <p className="mt-1 max-w-xl text-sm text-[#f4f2ed]/75">All deadlines, court dates &amp; obligations.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="ghost" size="sm" className="border border-white/15 text-[#f4f2ed] hover:bg-white/10" onClick={() => setShowTour((v) => !v)}>
              <HelpCircle className="h-4 w-4" /> Show me around
            </Button>
            {hasPermission('calendar.create') ? (
              <Button type="button" size="sm" className="bg-muted-gold text-midnight-navy hover:bg-muted-gold/90" onClick={() => setShowAdd(true)}>
                <Plus className="h-4 w-4" /> Add event
              </Button>
            ) : null}
            <Button type="button" variant="ghost" size="sm" className="border border-white/15 text-[#f4f2ed] hover:bg-white/10" onClick={exportCsv}>
              CSV
            </Button>
            <Button type="button" variant="ghost" size="sm" className="border border-white/15 text-[#f4f2ed] hover:bg-white/10" onClick={exportIcs}>
              ICS
            </Button>
            <Link
              to={`/app/${firmId}/settings#calendar-integrations`}
              className="inline-flex h-8 items-center rounded-md border border-white/15 px-3 text-sm text-[#f4f2ed] hover:bg-white/10"
            >
              Google / Outlook sync
            </Link>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="border border-white/15 text-[#f4f2ed] hover:bg-white/10"
              onClick={() => setInfo('Import from ICS/CSV is planned — use Add event for now.')}
            >
              <Upload className="h-4 w-4" /> Import
            </Button>
          </div>
        </div>
      </div>

      {showTour ? (
        <Alert variant="info">
          Pick a date on the month grid to see obligations. Use tabs to focus on court dates or filings. Export CSV or ICS from the header for backups.
        </Alert>
      ) : null}
      {info ? <Alert variant="info">{info}</Alert> : null}
      {error ? <Alert variant="error">{error}</Alert> : null}

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-border/80 bg-warm-ivory/40 p-1">
        {tabs.map((t) => {
          const Icon = t.icon
          const active = tab === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                active ? 'bg-surface text-midnight-navy shadow-sm' : 'text-muted hover:text-midnight-navy',
              )}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          )
        })}
      </div>

      <>
          <div className="flex flex-col gap-3 rounded-xl border border-border/80 bg-surface px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setMonthCursor((m) => addMonths(m, -1))} aria-label="Previous month">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="min-w-[140px] text-center text-sm font-semibold text-midnight-navy">{monthLabel(monthCursor)}</span>
              <Button type="button" variant="ghost" size="sm" onClick={() => setMonthCursor((m) => addMonths(m, 1))} aria-label="Next month">
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  const t = startOfDay(new Date())
                  setMonthCursor(t)
                  setSelectedDay(t)
                }}
              >
                Today
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(['month', 'week', 'day', 'list'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  className={cn(
                    'rounded-md px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wide',
                    view === v ? 'bg-midnight-navy text-white' : 'bg-warm-ivory text-muted hover:text-midnight-navy',
                  )}
                >
                  {v === 'month' ? 'Mo' : v === 'week' ? 'Wk' : v === 'day' ? 'Day' : 'List'}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Select value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} className="h-9 min-w-[140px] text-xs">
                <option value="">All clients</option>
                {(contactsQuery.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.display_name}
                  </option>
                ))}
              </Select>
              <Select value={matterFilter} onChange={(e) => setMatterFilter(e.target.value)} className="h-9 min-w-[140px] text-xs">
                <option value="">All cases</option>
                {(mattersQuery.data ?? []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {formatMatterLabel(m)}
                  </option>
                ))}
              </Select>
              <Select value={urgencyFilter} onChange={(e) => setUrgencyFilter(e.target.value)} className="h-9 min-w-[130px] text-xs">
                <option value="all">All urgency</option>
                <option value="critical">Critical (≤3 days)</option>
                <option value="soon">Soon (≤7 days)</option>
                <option value="normal">Normal</option>
                <option value="past">Overdue</option>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 xl:grid-cols-[1fr_minmax(280px,320px)]">
            <Card className="overflow-hidden">
              <CardContent className="p-4">
                {view === 'month' ? (
                  <>
                    <div className="calendar-month-head">
                      {WEEKDAYS.map((d) => (
                        <span key={d} className="text-center text-[11px] font-semibold text-muted">
                          {d}
                        </span>
                      ))}
                    </div>
                    <div className="calendar-month-grid">
                      {monthGrid.map((day) => {
                        const inMonth = day.getMonth() === monthCursor.getMonth()
                        const selected = sameCalendarDay(day, selectedDay)
                        const isToday = sameCalendarDay(day, today)
                        const dayItems = itemsByDay.get(day.toDateString()) ?? []
                        return (
                          <button
                            key={day.toISOString()}
                            type="button"
                            onClick={() => setSelectedDay(startOfDay(day))}
                            className={cn(
                              'calendar-day-cell',
                              !inMonth && 'calendar-day-cell--muted',
                              selected && 'calendar-day-cell--selected',
                            )}
                          >
                            <span
                              className={cn(
                                'calendar-day-num',
                                isToday && !selected && 'calendar-day-num--today',
                                selected && 'calendar-day-num--selected',
                              )}
                            >
                              {day.getDate()}
                            </span>
                            {dayItems.length ? (
                              <span className="mt-1 flex justify-center gap-0.5">
                                {dayItems.slice(0, 3).map((it) => (
                                  <span
                                    key={`${it.source}-${it.id}`}
                                    className={cn(
                                      'h-1.5 w-1.5 rounded-full',
                                      it.kind === 'hearing' ? 'bg-muted-gold' : it.kind === 'deadline' ? 'bg-error/80' : 'bg-slate-teal',
                                    )}
                                  />
                                ))}
                              </span>
                            ) : null}
                          </button>
                        )
                      })}
                    </div>
                  </>
                ) : (
                  <div className="space-y-2">
                    {listViewRows.length ? (
                      listViewRows.map((i) => (
                        <div key={`${i.source}-${i.id}`} className="flex items-start justify-between gap-3 rounded-lg border border-border/70 px-3 py-2 text-sm">
                          <div>
                            <p className="font-medium text-midnight-navy">{i.title}</p>
                            <p className="text-xs text-muted">
                              {formatDateTime(i.starts_at)} · {KIND_LABEL[i.kind] ?? i.kind}
                              {i.matter_label ? ` · ${i.matter_label}` : ''}
                              {itemMetaExtra(i)}
                            </p>
                          </div>
                          <Badge className="capitalize">{itemUrgency(i)}</Badge>
                        </div>
                      ))
                    ) : (
                      <EmptyState title="No events in this view" description="Add an event or adjust filters." />
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-4 p-4">
                <div className="flex items-start gap-2">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-muted-gold" />
                  <div>
                    <p className="text-sm font-semibold text-midnight-navy">Upcoming critical dates</p>
                    <p className="text-xs text-muted">Click a date on the calendar for details.</p>
                  </div>
                </div>
                {selectedDayItems.length ? (
                  <div className="rounded-lg border border-border/70 bg-warm-ivory/40 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                      {selectedDay.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
                    </p>
                    <ul className="mt-2 space-y-2">
                      {selectedDayItems.map((i) => (
                        <li key={`${i.source}-${i.id}`} className="text-sm">
                          <span className="font-medium text-midnight-navy">{i.title}</span>
                          <span className="block text-xs text-muted">
                            {KIND_LABEL[i.kind]} · {formatDateTime(i.starts_at)}
                            {itemMetaExtra(i)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {upcomingCritical.length ? (
                  <ul className="space-y-2">
                    {upcomingCritical.map((i) => (
                      <li key={`up-${i.source}-${i.id}`} className="flex gap-2 text-sm">
                        <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-teal" />
                        <div>
                          <p className="font-medium text-midnight-navy">{i.title}</p>
                          <p className="text-xs text-muted">
                            {formatDateTime(i.starts_at)}
                            {itemMetaExtra(i)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted">No upcoming deadlines.</p>
                )}
              </CardContent>
            </Card>
          </div>
      </>

      {showAdd ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-midnight-navy/40 p-4" role="dialog" aria-modal="true">
          <Card className="w-full max-w-md">
            <CardContent className="space-y-4 pt-6">
              <h3 className="text-lg font-semibold text-midnight-navy">Add event</h3>
              <div>
                <Label>Client</Label>
                <Select
                  value={form.client_contact_id}
                  onChange={(e) =>
                    setForm((s) => ({
                      ...s,
                      client_contact_id: e.target.value,
                      matter_id: '',
                    }))
                  }
                >
                  <option value="">Select a client…</option>
                  {(contactsQuery.data ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.display_name}
                      {c.is_client ? '' : ' (contact)'}
                    </option>
                  ))}
                </Select>
                {contactsQuery.isLoading ? (
                  <p className="mt-1 text-xs text-muted">Loading clients…</p>
                ) : contactsQuery.error ? (
                  <p className="mt-1 text-xs text-error">Could not load clients.</p>
                ) : !(contactsQuery.data ?? []).length ? (
                  <p className="mt-1 text-xs text-muted">
                    No clients yet. Add them under{' '}
                    <Link to={`/app/${firmId}/contacts`} className="font-medium text-slate-teal underline">
                      Clients &amp; Contacts
                    </Link>
                    , then reopen this form.
                  </p>
                ) : null}
              </div>
              <div>
                <Label>Matter (optional)</Label>
                <MatterSelect
                  matters={mattersForAddForm}
                  value={form.matter_id}
                  disabled={Boolean(form.client_contact_id && addFormClientMattersQuery.isLoading)}
                  placeholder={form.client_contact_id ? 'No matter (client-wide)' : 'Firm-wide'}
                  onChange={onMatterPick}
                />
              </div>
              {(teamQuery.data ?? []).length ? (
                <div>
                  <Label>Handling team</Label>
                  <div className="mt-2 max-h-32 space-y-2 overflow-y-auto rounded-md border border-border/70 p-2">
                    {(teamQuery.data ?? []).map((member) => (
                      <label key={member.id} className="flex cursor-pointer items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={form.assignee_user_ids.includes(member.id)}
                          onChange={() => toggleAssignee(member.id)}
                        />
                        {member.label}
                      </label>
                    ))}
                  </div>
                </div>
              ) : null}
              <div>
                <Label>Title</Label>
                <Input value={form.title} onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))} placeholder="Motion filing deadline" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Type</Label>
                  <Select value={form.kind} onChange={(e) => setForm((s) => ({ ...s, kind: e.target.value as (typeof EVENT_KINDS)[number] }))}>
                    {EVENT_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {KIND_LABEL[k] ?? k}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label>Date &amp; time</Label>
                  <Input type="datetime-local" value={form.starts_at} onChange={(e) => setForm((s) => ({ ...s, starts_at: e.target.value }))} />
                </div>
              </div>
              <div className="flex gap-2">
                <Button type="button" loading={busy} onClick={() => void createEvent()}>
                  Save event
                </Button>
                <Button type="button" variant="ghost" onClick={() => setShowAdd(false)}>
                  Cancel
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  )
}