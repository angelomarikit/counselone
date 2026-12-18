import { type ReactNode, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock, Plus, Trash2 } from 'lucide-react'
import { TimeEntryTimer } from '@/features/billing/time-entry-timer'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MatterSelect } from '@/components/ui/matter-select'
import { enrichMatterRowsWithClientCompany, fetchMatterOptions } from '@/features/matters/matter-options'
import { formatMatterBrief } from '@/lib/matter-label'
import { EmptyState } from '@/components/layout/empty-state'
import { useFirm } from '@/features/firms/firm-provider'
import { normalizeCurrencyCode } from '@/lib/currencies'
import { formatUserError } from '@/lib/user-messages'
import { timeBillingStatusLabel } from '@/features/billing/time-billing-status'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

type TimeRow = {
  id: string
  matter_id: string
  user_id: string
  entry_date: string
  duration_minutes: number
  description: string | null
  billable: boolean
  amount: number
  currency: string
  rate_per_hour: number
  invoice_line_id: string | null
  invoice_status?: string | null
  recorderName?: string
  matters?: { reference_number: string; title: string; clientCompanyName?: string } | null
}

export function TimeEntriesPanel({ firmId, matterId }: { firmId: string; matterId?: string }) {
  const queryClient = useQueryClient()
  const { hasPermission, firm } = useFirm()
  const defaultCurrency = normalizeCurrencyCode(firm?.default_currency)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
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
    queryFn: () => fetchMatterOptions(firmId, 300),
  })

  const entriesQuery = useQuery({
    queryKey: ['time-entries', firmId, matterId],
    enabled: hasPermission('time.read'),
    queryFn: async () => {
      let q = supabase
        .from('time_entries')
        .select(
          'id, matter_id, user_id, entry_date, duration_minutes, description, billable, amount, currency, rate_per_hour, invoice_line_id',
        )
        .eq('firm_id', firmId)
        .order('entry_date', { ascending: false })
        .limit(200)
      if (matterId) q = q.eq('matter_id', matterId)
      const { data, error: qErr } = await q
      if (qErr) throw qErr
      const raw = data ?? []
      const ids = [...new Set(raw.map((r) => r.matter_id))]
      const map = new Map<string, { reference_number: string; title: string; clientCompanyName: string }>()
      if (ids.length) {
        const { data: matters } = await supabase
          .from('matters')
          .select('id, reference_number, title, client_contact_id')
          .in('id', ids)
        const enriched = await enrichMatterRowsWithClientCompany(
          firmId,
          (matters ?? []) as { id: string; reference_number: string; title: string; client_contact_id: string | null }[],
        )
        for (const m of enriched) {
          map.set(m.id, {
            reference_number: m.reference_number,
            title: m.title,
            clientCompanyName: m.clientCompanyName,
          })
        }
      }
      const userIds = [...new Set(raw.map((r) => r.user_id))]
      const nameMap = new Map<string, string>()
      if (userIds.length) {
        const { data: profiles } = await supabase.from('profiles').select('id, full_name').in('id', userIds)
        for (const p of profiles ?? []) nameMap.set(p.id, p.full_name?.trim() || 'Staff')
      }
      const lineIds = [...new Set(raw.map((r) => r.invoice_line_id).filter((id): id is string => Boolean(id)))]
      const invoiceStatusByLine = new Map<string, string>()
      if (lineIds.length) {
        const { data: lines } = await supabase.from('invoice_lines').select('id, invoice_id').in('id', lineIds)
        const invIds = [...new Set((lines ?? []).map((l) => l.invoice_id))]
        const invStatus = new Map<string, string>()
        if (invIds.length) {
          const { data: invoices } = await supabase.from('invoices').select('id, status').in('id', invIds)
          for (const inv of invoices ?? []) invStatus.set(inv.id, inv.status)
        }
        for (const line of lines ?? []) {
          const st = invStatus.get(line.invoice_id)
          if (st) invoiceStatusByLine.set(line.id, st)
        }
      }
      return raw.map((r) => ({
        ...r,
        matters: map.get(r.matter_id) ?? null,
        recorderName: nameMap.get(r.user_id) ?? 'Staff',
        invoice_status: r.invoice_line_id ? (invoiceStatusByLine.get(r.invoice_line_id) ?? null) : null,
      })) as TimeRow[]
    },
  })

  const canDeleteEntry = (row: TimeRow) =>
    !row.invoice_line_id && (hasPermission('time.edit') || hasPermission('time.create'))

  const removeEntry = async (id: string) => {
    if (!window.confirm('Delete this time entry? This cannot be undone.')) return
    setError(null)
    setDeletingId(id)
    const { error: dErr } = await supabase.rpc('delete_time_entry', { p_firm_id: firmId, p_time_entry_id: id })
    setDeletingId(null)
    if (dErr) setError(formatUserError(dErr, 'Could not delete this time entry.'))
    else await queryClient.invalidateQueries({ queryKey: ['time-entries', firmId] })
  }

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
                  <MatterSelect
                    matters={mattersQuery.data ?? []}
                    value={form.matter_id}
                    onChange={(id) => setForm((s) => ({ ...s, matter_id: id }))}
                  />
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
              Client and matter come from your selection. Billing rate and currency default from the client profile in
              Billing when you prepare a statement.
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
                    <th>Recorded by</th>
                    <th className="text-right">Hours</th>
                    <th>Billing status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className="whitespace-nowrap text-midnight-navy">{r.entry_date}</td>
                      {!matterId ? (
                        <td className="max-w-sm text-sm text-midnight-navy">{formatMatterBrief(r.matters)}</td>
                      ) : null}
                      <td className="max-w-md text-midnight-navy">{r.description || 'Professional time'}</td>
                      <td className="whitespace-nowrap text-sm text-muted">{r.recorderName}</td>
                      <td className="text-right tabular-nums">{(r.duration_minutes / 60).toFixed(2)}</td>
                      <td>
                        <Badge
                          className={cn(
                            !r.billable && 'bg-warm-ivory text-muted',
                            r.billable && !r.invoice_line_id && 'border-amber-200/80 bg-amber-50 text-amber-900',
                            r.invoice_line_id && 'border-slate-teal/30 bg-slate-teal/10 text-slate-teal',
                          )}
                        >
                          {timeBillingStatusLabel({
                            billable: r.billable,
                            invoice_line_id: r.invoice_line_id,
                            invoice_status: r.invoice_status,
                          })}
                        </Badge>
                      </td>
                      <td className="text-right">
                        {canDeleteEntry(r) ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            loading={deletingId === r.id}
                            disabled={Boolean(deletingId && deletingId !== r.id)}
                            onClick={() => void removeEntry(r.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </Button>
                        ) : null}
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