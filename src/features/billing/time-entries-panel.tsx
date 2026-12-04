import { type ReactNode, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock, Plus } from 'lucide-react'
import { TimeEntryTimer } from '@/features/billing/time-entry-timer'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { EmptyState } from '@/components/layout/empty-state'
import { useFirm } from '@/features/firms/firm-provider'
import { normalizeCurrencyCode } from '@/lib/currencies'
import { formatUserError } from '@/lib/user-messages'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

type TimeRow = {
  id: string
  matter_id: string
  entry_date: string
  duration_minutes: number
  description: string | null
  billable: boolean
  amount: number
  currency: string
  rate_per_hour: number
  invoice_line_id: string | null
  matters?: { reference_number: string; title: string } | null
}

export function TimeEntriesPanel({ firmId, matterId }: { firmId: string; matterId?: string }) {
  const queryClient = useQueryClient()
  const { hasPermission, firm } = useFirm()
  const defaultCurrency = normalizeCurrencyCode(firm?.default_currency)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState(() => ({
    matter_id: matterId ?? '',
    hours: '1',
    description: '',
    entry_date: new Date().toISOString().slice(0, 10),
    billable: true,
  }))

  const mattersQuery = useQuery({
    queryKey: ['time-matter-options', firmId],
    enabled: hasPermission('time.create'),
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('matters')
        .select('id, reference_number, title, client_contact_id')
        .eq('firm_id', firmId)
        .order('updated_at', { ascending: false })
        .limit(300)
      if (qErr) throw qErr
      const rows = data ?? []
      const clientIds = [...new Set(rows.map((m) => m.client_contact_id).filter((x): x is string => Boolean(x)))]
      const names = new Map<string, string>()
      if (clientIds.length) {
        const { data: contacts } = await supabase.from('contacts').select('id, display_name').in('id', clientIds)
        for (const c of contacts ?? []) names.set(c.id, c.display_name)
      }
      return rows.map((m) => ({
        id: m.id,
        reference_number: m.reference_number,
        title: m.title,
        client_name: m.client_contact_id ? (names.get(m.client_contact_id) ?? null) : null,
      }))
    },
  })

  const entriesQuery = useQuery({
    queryKey: ['time-entries', firmId, matterId],
    enabled: hasPermission('time.read'),
    queryFn: async () => {
      let q = supabase
        .from('time_entries')
        .select(
          'id, matter_id, entry_date, duration_minutes, description, billable, amount, currency, rate_per_hour, invoice_line_id',
        )
        .eq('firm_id', firmId)
        .order('entry_date', { ascending: false })
        .limit(200)
      if (matterId) q = q.eq('matter_id', matterId)
      const { data, error: qErr } = await q
      if (qErr) throw qErr
      const raw = data ?? []
      const ids = [...new Set(raw.map((r) => r.matter_id))]
      const map = new Map<string, { reference_number: string; title: string }>()
      if (ids.length) {
        const { data: matters } = await supabase.from('matters').select('id, reference_number, title').in('id', ids)
        for (const m of matters ?? []) map.set(m.id, m)
      }
      return raw.map((r) => ({ ...r, matters: map.get(r.matter_id) ?? null })) as TimeRow[]
    },
  })

  const createEntry = async () => {
    const mid = matterId ?? form.matter_id
    const hours = Number(form.hours)
    if (!mid) {
      setError('Select a matter.')
      return
    }
    if (!Number.isFinite(hours) || hours <= 0) {
      setError('Enter a valid duration in hours.')
      return
    }
    setBusy(true)
    setError(null)
    const { error: cErr } = await supabase.rpc('create_time_entry', {
      p_firm_id: firmId,
      p_matter_id: mid,
      p_duration_minutes: Math.round(hours * 60),
      p_description: form.description.trim() || null,
      p_entry_date: form.entry_date,
      p_billable: form.billable,
      p_currency: defaultCurrency,
    })
    setBusy(false)
    if (cErr) setError(cErr.message)
    else {
      setForm((s) => ({ ...s, hours: '1', description: '' }))
      await queryClient.invalidateQueries({ queryKey: ['time-entries', firmId] })
    }
  }

  const stats = useMemo(() => {
    const rows = entriesQuery.data ?? []
    const hoursOf = (list: TimeRow[]) => list.reduce((s, r) => s + r.duration_minutes, 0) / 60
    return {
      totalHours: hoursOf(rows),
      unbilledHours: hoursOf(rows.filter((r) => r.billable && !r.invoice_line_id)),
      billedHours: hoursOf(rows.filter((r) => r.invoice_line_id)),
      count: rows.length,
    }
  }, [entriesQuery.data])

  const rows = entriesQuery.data ?? []

  if (!hasPermission('time.read')) {
    return <Alert variant="warning">You do not have permission to view time entries.</Alert>
  }

  return (
    <div className="workspace-full">
      {error ? <Alert variant="error">{error}</Alert> : null}
      {entriesQuery.error ? (
        <Alert variant="error">
          {(entriesQuery.error as Error).message.includes('schema')
            ? 'Apply migration 20251131000001_phase5_time_billing.sql.'
            : (entriesQuery.error as Error).message}
        </Alert>
      ) : null}

      {hasPermission('time.create') ? (
        <TimeEntryTimer
          storageKey={`counselone:timer:${firmId}:${matterId ?? 'all'}`}
          matters={mattersQuery.data ?? []}
          fixedMatterId={matterId}
          loading={busy}
          onSave={async ({ matter_id, description, duration_minutes, billable }) => {
            setBusy(true)
            setError(null)
            const { error: cErr } = await supabase.rpc('create_time_entry', {
              p_firm_id: firmId,
              p_matter_id: matter_id,
              p_duration_minutes: duration_minutes,
              p_description: description || null,
              p_entry_date: new Date().toISOString().slice(0, 10),
              p_billable: billable,
              p_currency: defaultCurrency,
            })
            setBusy(false)
            if (cErr) setError(formatUserError(cErr, 'Could not save the time entry.'))
            else await queryClient.invalidateQueries({ queryKey: ['time-entries', firmId] })
          }}
        />
      ) : null}

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Unbilled hours" value={`${stats.unbilledHours.toFixed(2)}h`} accent="teal" />
        <StatCard label="Billed hours" value={`${stats.billedHours.toFixed(2)}h`} accent="gold" />
        <StatCard label="Total hours" value={`${stats.totalHours.toFixed(2)}h`} />
        <StatCard label="Entries" value={String(stats.count)} />
      </div>

      {hasPermission('time.create') ? (
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-border/60 bg-warm-ivory/30 py-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="h-5 w-5 text-slate-teal" />
              Record time
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 lg:p-6">
            <div
              className={cn(
                'grid gap-4',
                matterId
                  ? 'lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]'
                  : 'lg:grid-cols-[repeat(5,minmax(0,1fr))_auto]',
              )}
            >
              {!matterId ? (
                <Field label="Matter">
                  <Select value={form.matter_id} onChange={(e) => setForm((s) => ({ ...s, matter_id: e.target.value }))}>
                    <option value="">Select matter…</option>
                    {(mattersQuery.data ?? []).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.client_name ? `${m.client_name} — ` : ''}
                        {m.reference_number} · {m.title}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : null}
              <Field label="Hours">
                <Input
                  type="number"
                  min="0.1"
                  step="0.25"
                  value={form.hours}
                  onChange={(e) => setForm((s) => ({ ...s, hours: e.target.value }))}
                />
              </Field>
              <Field label="Date">
                <Input type="date" value={form.entry_date} onChange={(e) => setForm((s) => ({ ...s, entry_date: e.target.value }))} />
              </Field>
              <Field label="Description" className={matterId ? 'lg:col-span-2' : 'lg:col-span-2'}>
                <Input
                  placeholder="Activity narrative"
                  value={form.description}
                  onChange={(e) => setForm((s) => ({ ...s, description: e.target.value }))}
                />
              </Field>
              <Field label="Billable" className="flex flex-col justify-end">
                <label className="flex h-10 items-center gap-2 rounded-md border border-border bg-surface px-3 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-midnight-navy"
                    checked={form.billable}
                    onChange={(e) => setForm((s) => ({ ...s, billable: e.target.checked }))}
                  />
                  Billable
                </label>
              </Field>
              <div className="flex items-end">
                <Button type="button" className="w-full min-w-[9rem] whitespace-nowrap" loading={busy} onClick={() => void createEntry()}>
                  <Plus className="h-4 w-4" /> Save entry
                </Button>
              </div>
            </div>
            <p className="mt-3 text-xs text-muted">
              No currency or rate here — you set the rate per hour, currency and VAT when you create the invoice in
              Billing.
            </p>
          </CardContent>
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-border/60 py-4">
          <CardTitle className="text-base">Time ledger</CardTitle>
          <span className="text-xs text-muted">Hours only — priced at billing time</span>
        </CardHeader>
        <CardContent className="p-0">
          {entriesQuery.isLoading ? (
            <p className="p-6 text-sm text-muted">Loading…</p>
          ) : !rows.length ? (
            <div className="p-6">
              <EmptyState icon={Clock} title="No time recorded" description="Use the form above to log billable or non-billable time." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    {!matterId ? <th>Matter</th> : null}
                    <th>Description</th>
                    <th className="text-right">Hours</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className="whitespace-nowrap text-midnight-navy">{r.entry_date}</td>
                      {!matterId ? (
                        <td>
                          <span className="font-medium text-slate-teal">{r.matters?.reference_number ?? '—'}</span>
                          {r.matters?.title ? (
                            <span className="mt-0.5 block text-xs text-muted">{r.matters.title}</span>
                          ) : null}
                        </td>
                      ) : null}
                      <td className="max-w-md text-midnight-navy">{r.description || 'Professional time'}</td>
                      <td className="text-right tabular-nums">{(r.duration_minutes / 60).toFixed(2)}</td>
                      <td>
                        {r.invoice_line_id ? (
                          <Badge className="border-slate-teal/30 bg-slate-teal/10 text-slate-teal">Billed</Badge>
                        ) : r.billable ? (
                          <Badge>Unbilled</Badge>
                        ) : (
                          <Badge className="bg-warm-ivory text-muted">Non-billable</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

    </div>
  )
}

function StatCard({
  label,
  value,
  accent,
}: {
  label: string
  value: string
  accent?: 'teal' | 'gold'
}) {
  return (
    <div
      className={cn(
        'rounded-[var(--radius-panel)] border border-border/80 bg-surface px-5 py-4 shadow-(--shadow-card)',
        accent === 'teal' && 'border-l-4 border-l-slate-teal',
        accent === 'gold' && 'border-l-4 border-l-muted-gold',
      )}
    >
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-midnight-navy tabular-nums">{value}</p>
    </div>
  )
}

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <Label className="mb-1.5 text-xs uppercase tracking-wide text-muted">{label}</Label>
      {children}
    </div>
  )
}