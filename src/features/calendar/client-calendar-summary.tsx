import { useQuery } from '@tanstack/react-query'
import { Calendar } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { useFirm } from '@/features/firms/firm-provider'
import { supabase } from '@/lib/supabase'
import { formatDateTime } from '@/lib/utils'

const KIND_LABEL: Record<string, string> = {
  deadline: 'Filing deadline',
  hearing: 'Court date',
  meeting: 'Meeting',
  reminder: 'Reminder',
  other: 'Other',
}

export function ClientCalendarSummary({
  firmId,
  contactId,
  contactName,
}: {
  firmId: string
  contactId: string
  contactName: string
}) {
  const { hasPermission } = useFirm()

  const summaryQuery = useQuery({
    queryKey: ['client-calendar-events', firmId, contactId],
    enabled: hasPermission('calendar.read'),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_client_calendar_events', {
        p_firm_id: firmId,
        p_contact_id: contactId,
        p_limit: 15,
      })
      if (error) throw error
      return (data ?? []) as {
        id: string
        title: string
        kind: string
        starts_at: string
        matter_id: string | null
      }[]
    },
  })

  if (!hasPermission('calendar.read')) {
    return <Alert variant="warning">You do not have permission to view calendar entries.</Alert>
  }

  const rows = summaryQuery.data ?? []
  const upcoming = rows.filter((e) => new Date(e.starts_at).getTime() >= Date.now())
  const past = rows.filter((e) => new Date(e.starts_at).getTime() < Date.now())

  return (
    <div className="space-y-3">
      <p className="flex items-center gap-2 text-sm font-semibold text-midnight-navy">
        <Calendar className="h-4 w-4 text-slate-teal" />
        Calendar summary — {contactName}
      </p>
      {summaryQuery.isLoading ? (
        <p className="text-sm text-muted">Loading calendar entries…</p>
      ) : !rows.length ? (
        <p className="text-sm text-muted">No calendar entries linked to this client yet.</p>
      ) : (
        <>
          {upcoming.length ? (
            <EventListGroup title="Upcoming" items={upcoming} />
          ) : (
            <p className="text-sm text-muted">No upcoming dates.</p>
          )}
          {past.length ? <EventListGroup title="Past" items={past.slice(-5)} muted /> : null}
        </>
      )}
    </div>
  )
}

function EventListGroup({
  title,
  items,
  muted,
}: {
  title: string
  items: { id: string; title: string; kind: string; starts_at: string }[]
  muted?: boolean
}) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{title}</p>
      <ul className={`mt-2 space-y-2 ${muted ? 'opacity-80' : ''}`}>
        {items.map((e) => (
          <li key={e.id} className="rounded-lg border border-border/70 bg-warm-ivory/30 px-3 py-2 text-sm">
            <span className="font-medium text-midnight-navy">{e.title}</span>
            <span className="mt-0.5 block text-xs text-muted">
              {KIND_LABEL[e.kind] ?? e.kind} · {formatDateTime(e.starts_at)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}