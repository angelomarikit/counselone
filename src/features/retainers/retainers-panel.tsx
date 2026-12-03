import { type ReactNode, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock, FileText, Hourglass, ListFilter, Plus, Timer } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { EmptyState } from '@/components/layout/empty-state'
import { CurrencyFilter } from '@/components/ui/currency-filter'
import { useFirm } from '@/features/firms/firm-provider'
import { normalizeCurrencyCode } from '@/lib/currencies'
import { uniqueCurrencyCodes } from '@/lib/currency-aggregate'
import { formatMoney } from '@/lib/money'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

type RetainerRow = {
  id: string
  matter_id: string
  title: string
  currency: string
  fee_amount: number | null
  included_hours: number
  hours_used: number
  rollover_hours: number
  start_date: string
  end_date: string | null
  status: string
  matters?: { reference_number: string; title: string } | null
}

type SidebarMode = 'create' | 'allocate'
type StatusFilter = 'all' | 'active' | 'inactive'

export function RetainersPanel({ firmId }: { firmId: string }) {
  const queryClient = useQueryClient()
  const { firm, hasPermission } = useFirm()
  const defaultCurrency = normalizeCurrencyCode(firm?.default_currency)
  const [currencyFilter, setCurrencyFilter] = useState(defaultCurrency)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sidebarMode, setSidebarMode] = useState<SidebarMode>('create')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active')
  const [selectedRetainerId, setSelectedRetainerId] = useState('')
  const [allocateRetainerId, setAllocateRetainerId] = useState('')
  const [timeEntryId, setTimeEntryId] = useState('')
  const [form, setForm] = useState(() => ({
    matter_id: '',
    title: '',
    included_hours: '10',
    fee_amount: '',
    start_date: new Date().toISOString().slice(0, 10),
    rollover_hours: '0',
    rollover_months: '0',
  }))

  const retainersQuery = useQuery({
    queryKey: ['retainer-agreements', firmId],
    enabled: hasPermission('retainer.read'),
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('retainer_agreements')
        .select('id, matter_id, title, currency, fee_amount, included_hours, hours_used, rollover_hours, start_date, end_date, status')
        .eq('firm_id', firmId)
        .order('start_date', { ascending: false })
        .limit(100)
      if (qErr) throw qErr
      const raw = data ?? []
      const ids = [...new Set(raw.map((r) => r.matter_id))]
      const map = new Map<string, { reference_number: string; title: string }>()
      if (ids.length) {
        const { data: matters } = await supabase.from('matters').select('id, reference_number, title').in('id', ids)
        for (const m of matters ?? []) map.set(m.id, m)
      }
      return raw.map((r) => ({ ...r, matters: map.get(r.matter_id) ?? null })) as RetainerRow[]
    },
  })

  const mattersQuery = useQuery({
    queryKey: ['retainer-matter-options', firmId],
    enabled: hasPermission('retainer.create'),
    queryFn: async () => {
      const { data } = await supabase.from('matters').select('id, reference_number, title').eq('firm_id', firmId).limit(100)
      return data ?? []
    },
  })

  const unallocatedTimeQuery = useQuery({
    queryKey: ['retainer-time-options', firmId, allocateRetainerId],
    enabled: Boolean(allocateRetainerId) && hasPermission('retainer.manage'),
    queryFn: async () => {
      const ret = retainersQuery.data?.find((r) => r.id === allocateRetainerId)
      if (!ret) return []
      const { data: used } = await supabase.from('retainer_usage').select('time_entry_id').eq('firm_id', firmId)
      const usedSet = new Set((used ?? []).map((u) => u.time_entry_id))
      const { data: entries } = await supabase
        .from('time_entries')
        .select('id, entry_date, duration_minutes, description')
        .eq('firm_id', firmId)
        .eq('matter_id', ret.matter_id)
        .order('entry_date', { ascending: false })
        .limit(50)
      return (entries ?? []).filter((e) => !usedSet.has(e.id))
    },
  })

  const rows = retainersQuery.data ?? []

  const stats = useMemo(() => {
    const list = retainersQuery.data ?? []
    const cur = normalizeCurrencyCode(currencyFilter)
    const inCurrency = list.filter((r) => normalizeCurrencyCode(r.currency) === cur)
    const active = inCurrency.filter((r) => r.status === 'active').length
    const remaining = inCurrency
      .filter((r) => r.status === 'active')
      .reduce((s, r) => s + (Number(r.included_hours) + Number(r.rollover_hours) - Number(r.hours_used)), 0)
    return {
      active,
      total: inCurrency.length,
      remaining,
      currencies: uniqueCurrencyCodes(list, (r) => r.currency),
    }
  }, [retainersQuery.data, currencyFilter])

  const filteredRows = useMemo(() => {
    const list = retainersQuery.data ?? []
    const cur = normalizeCurrencyCode(currencyFilter)
    let scoped = list.filter((r) => normalizeCurrencyCode(r.currency) === cur)
    if (statusFilter === 'all') return scoped
    if (statusFilter === 'active') return scoped.filter((r) => r.status === 'active')
    return scoped.filter((r) => r.status !== 'active')
  }, [retainersQuery.data, statusFilter, currencyFilter])

  const selectedRetainer = useMemo(() => {
    const list = retainersQuery.data ?? []
    return list.find((r) => r.id === selectedRetainerId) ?? null
  }, [retainersQuery.data, selectedRetainerId])

  const selectRetainer = (id: string) => {
    setSelectedRetainerId(id)
    setAllocateRetainerId(id)
    setTimeEntryId('')
    if (hasPermission('retainer.manage')) setSidebarMode('allocate')
  }

  const createRetainer = async () => {
    const hours = Number(form.included_hours)
    const fee = form.fee_amount ? Number(form.fee_amount) : undefined
    if (!form.matter_id || !form.title.trim()) {
      setError('Matter and title are required.')
      return
    }
    if (!Number.isFinite(hours) || hours <= 0) {
      setError('Enter valid included hours.')
      return
    }
    setBusy(true)
    setError(null)
    const { data, error: cErr } = await supabase.rpc('create_retainer_agreement', {
      p_firm_id: firmId,
      p_matter_id: form.matter_id,
      p_title: form.title.trim(),
      p_included_hours: hours,
      p_fee_amount: fee,
      p_start_date: form.start_date,
      p_rollover_hours: Number(form.rollover_hours) || 0,
      p_rollover_months: Number(form.rollover_months) || 0,
    })
    setBusy(false)
    if (cErr) setError(cErr.message)
    else {
      setForm((s) => ({ ...s, title: '', fee_amount: '' }))
      await queryClient.invalidateQueries({ queryKey: ['retainer-agreements', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['retainer-period-summary', firmId] })
      if (data) selectRetainer(String(data))
    }
  }

  const allocate = async () => {
    if (!allocateRetainerId || !timeEntryId) {
      setError('Select a retainer and an unallocated time entry.')
      return
    }
    setBusy(true)
    setError(null)
    const { error: aErr } = await supabase.rpc('allocate_time_to_retainer', {
      p_firm_id: firmId,
      p_retainer_id: allocateRetainerId,
      p_time_entry_id: timeEntryId,
    })
    setBusy(false)
    if (aErr) setError(aErr.message)
    else {
      setTimeEntryId('')
      await queryClient.invalidateQueries({ queryKey: ['retainer-agreements', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['retainer-period-summary', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['retainer-time-options', firmId] })
    }
  }

  const showSidebar =
    hasPermission('retainer.create') || hasPermission('retainer.manage')

  if (!hasPermission('retainer.read')) {
    return <Alert variant="warning">You do not have permission to view retainers.</Alert>
  }

  return (
    <div className="workspace-full space-y-6">
      {error ? <Alert variant="error">{error}</Alert> : null}

      <CurrencyFilter
        value={currencyFilter}
        currencies={stats.currencies}
        firmDefault={defaultCurrency}
        onChange={setCurrencyFilter}
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-stretch">
        <div className="retainer-hero">
          <div className="pointer-events-none absolute -right-6 -top-8 opacity-[0.14]">
            <Hourglass className="h-36 w-36" strokeWidth={1} />
          </div>
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/70">Included hours</p>
              <p className="mt-1 font-display text-3xl font-semibold tracking-tight tabular-nums">
                {stats.remaining.toFixed(2)}h
              </p>
              <p className="mt-1 text-sm text-white/75">
                Remaining across {stats.active} active agreement{stats.active === 1 ? '' : 's'}
              </p>
            </div>
            {selectedRetainer ? (
              <SelectedRetainerSummary firmId={firmId} retainer={selectedRetainer} />
            ) : (
              <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm">
                <p className="text-[10px] uppercase tracking-wider text-white/60">Register</p>
                <p className="text-lg font-semibold tabular-nums">{stats.total} agreement{stats.total === 1 ? '' : 's'}</p>
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-col justify-center gap-2 rounded-[var(--radius-panel)] border border-dashed border-border/90 bg-surface/80 px-4 py-3 lg:max-w-xs">
          <p className="text-xs font-medium text-muted-gold">Create an agreement</p>
          <p className="text-xs text-muted">
            Use <strong>New agreement</strong> below, or Finance → Retainers &amp; trust. Set included hours and rollover
            months per client policy.
          </p>
          <p className="flex items-start gap-2 text-sm text-midnight-navy">
            <Timer className="mt-0.5 h-4 w-4 shrink-0 text-slate-teal" aria-hidden />
            Record time on the matter first, then apply those entries against the retainer allowance.
          </p>
        </div>
      </div>

      <div className="workflow-pipeline flex flex-wrap items-center gap-2 rounded-[var(--radius-panel)] border border-border/70 bg-warm-ivory/40 px-4 py-2.5 text-xs">
        <span className="workflow-pipeline__step">Create agreement</span>
        <span className="text-slate-teal/70">→</span>
        <span className="workflow-pipeline__step">Log time on matter</span>
        <span className="text-slate-teal/70">→</span>
        <span className="workflow-pipeline__step">Allocate to allowance</span>
      </div>

      <div
        className={cn(
          'grid gap-6',
          showSidebar && 'xl:grid-cols-[minmax(300px,360px)_1fr]',
        )}
      >
        {showSidebar ? (
          <aside className="composer-aside composer-aside--retainers space-y-4 xl:sticky xl:top-4 xl:order-2 xl:self-start">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-teal/15 text-midnight-navy">
                <FileText className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-lg font-semibold text-midnight-navy">Retainer desk</h2>
                <p className="text-xs text-muted">Create agreements or apply recorded time</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-lg border border-border/80 bg-warm-ivory/50 p-1">
              {hasPermission('retainer.create') ? (
                <button
                  type="button"
                  className={cn('kind-pill w-full', sidebarMode === 'create' && 'kind-pill--active')}
                  onClick={() => setSidebarMode('create')}
                >
                  New agreement
                </button>
              ) : null}
              {hasPermission('retainer.manage') ? (
                <button
                  type="button"
                  className={cn(
                    'kind-pill w-full',
                    sidebarMode === 'allocate' && 'kind-pill--active',
                    !hasPermission('retainer.create') && 'col-span-2',
                  )}
                  onClick={() => setSidebarMode('allocate')}
                >
                  Apply time
                </button>
              ) : null}
            </div>

            {sidebarMode === 'create' && hasPermission('retainer.create') ? (
              <>
                <FormSection title="Agreement">
                  <Field label="Matter">
                    <Select value={form.matter_id} onChange={(e) => setForm((s) => ({ ...s, matter_id: e.target.value }))}>
                      <option value="">Choose matter…</option>
                      {(mattersQuery.data ?? []).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.reference_number} — {m.title}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Title">
                    <Input placeholder="e.g. Annual advisory" value={form.title} onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))} />
                  </Field>
                </FormSection>
                <FormSection title="Allowance">
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Included hours">
                      <Input type="number" step="0.25" value={form.included_hours} onChange={(e) => setForm((s) => ({ ...s, included_hours: e.target.value }))} />
                    </Field>
                    <Field label="Rollover">
                      <Input type="number" step="0.25" value={form.rollover_hours} onChange={(e) => setForm((s) => ({ ...s, rollover_hours: e.target.value }))} />
                    </Field>
                    <Field label="Rollover period (months)">
                      <Input
                        type="number"
                        min="0"
                        max="36"
                        value={form.rollover_months}
                        onChange={(e) => setForm((s) => ({ ...s, rollover_months: e.target.value }))}
                        placeholder="e.g. 3 — unused hours roll for this many months"
                      />
                    </Field>
                  </div>
                  <Field label="Retainer fee (optional)">
                    <Input type="number" step="0.01" placeholder="0.00" value={form.fee_amount} onChange={(e) => setForm((s) => ({ ...s, fee_amount: e.target.value }))} />
                  </Field>
                  <Field label="Start date">
                    <Input type="date" value={form.start_date} onChange={(e) => setForm((s) => ({ ...s, start_date: e.target.value }))} />
                  </Field>
                </FormSection>
                <Button type="button" className="w-full" loading={busy} onClick={() => void createRetainer()}>
                  <Plus className="h-4 w-4" /> Create agreement
                </Button>
              </>
            ) : null}

            {sidebarMode === 'allocate' && hasPermission('retainer.manage') ? (
              <>
                <FormSection title="Apply to allowance">
                  <Field label="Retainer">
                    <Select
                      value={allocateRetainerId}
                      onChange={(e) => {
                        setAllocateRetainerId(e.target.value)
                        setSelectedRetainerId(e.target.value)
                        setTimeEntryId('')
                      }}
                    >
                      <option value="">Choose active retainer…</option>
                      {rows
                        .filter((r) => r.status === 'active')
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title} ({r.matters?.reference_number})
                          </option>
                        ))}
                    </Select>
                  </Field>
                  <Field label="Unallocated time entry">
                    <Select
                      value={timeEntryId}
                      disabled={!allocateRetainerId}
                      onChange={(e) => setTimeEntryId(e.target.value)}
                    >
                      <option value="">{allocateRetainerId ? 'Select entry…' : 'Pick a retainer first'}</option>
                      {(unallocatedTimeQuery.data ?? []).map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.entry_date} — {(t.duration_minutes / 60).toFixed(2)}h
                          {t.description ? ` · ${t.description.slice(0, 40)}` : ''}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  {allocateRetainerId && !(unallocatedTimeQuery.data ?? []).length && !unallocatedTimeQuery.isLoading ? (
                    <p className="text-xs text-muted">No unallocated time on this matter. Add time entries under Billing first.</p>
                  ) : null}
                  <Button
                    type="button"
                    className="w-full"
                    loading={busy}
                    disabled={!allocateRetainerId || !timeEntryId}
                    onClick={() => void allocate()}
                  >
                    <Clock className="h-4 w-4" /> Apply hours
                  </Button>
                </FormSection>
              </>
            ) : null}
          </aside>
        ) : null}

        <section className={cn('ledger-frame flex min-h-[360px] flex-col', showSidebar && 'xl:order-1')}>
          <div className="ledger-frame__bar">
            <span className="font-display text-base font-semibold">Agreements</span>
            <Badge className="border-white/20 bg-white/10 font-normal text-[#f4f2ed]">{filteredRows.length} shown</Badge>
          </div>

          <div className="ledger-toolbar">
            <div className="flex items-center gap-2 text-sm font-medium text-midnight-navy">
              <ListFilter className="h-4 w-4 text-muted" aria-hidden />
              View
            </div>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { value: 'active', label: 'Active' },
                  { value: 'all', label: 'All' },
                  { value: 'inactive', label: 'Ended' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                    statusFilter === opt.value
                      ? 'bg-midnight-navy text-[#f4f2ed]'
                      : 'bg-surface text-muted hover:bg-warm-ivory',
                  )}
                  onClick={() => setStatusFilter(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {retainersQuery.isLoading ? (
            <p className="p-8 text-sm text-muted">Loading agreements…</p>
          ) : !rows.length ? (
            <div className="flex flex-1 flex-col items-center justify-center border-t border-dashed border-border/60 bg-warm-ivory/25 p-8">
              <EmptyState
                icon={FileText}
                title="No retainer agreements"
                description="Create an agreement on a matter to track included hours and utilization."
              />
              {hasPermission('retainer.create') ? (
                <Button type="button" className="mt-6" onClick={() => setSidebarMode('create')}>
                  <Plus className="h-4 w-4" /> Start with new agreement
                </Button>
              ) : null}
            </div>
          ) : !filteredRows.length ? (
            <p className="p-8 text-center text-sm text-muted">No agreements match this filter.</p>
          ) : (
            <>
              <div className="grid gap-3 border-b border-border/60 p-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredRows.map((r) => {
                  const active = selectedRetainerId === r.id
                  const allowance = Number(r.included_hours) + Number(r.rollover_hours)
                  const used = Number(r.hours_used)
                  const remaining = allowance - used
                  const pct = allowance > 0 ? Math.min(100, (used / allowance) * 100) : 0
                  return (
                    <button
                      key={r.id}
                      type="button"
                      className={cn('retainer-agreement-card', active && 'retainer-agreement-card--active')}
                      onClick={() => selectRetainer(r.id)}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 text-left">
                          <p className="font-semibold text-slate-teal">{r.matters?.reference_number ?? 'Matter'}</p>
                          <p className="truncate text-sm font-medium text-midnight-navy">{r.title}</p>
                        </div>
                        <Badge
                          className={cn(
                            'shrink-0 capitalize',
                            r.status === 'active'
                              ? 'border-success/30 bg-success/10 text-success'
                              : 'border-border bg-warm-ivory text-muted',
                          )}
                        >
                          {r.status}
                        </Badge>
                      </div>
                      <UtilizationBar pct={pct} />
                      <UtilizationMeta used={used} allowance={allowance} remaining={remaining} />
                      {r.fee_amount != null ? (
                        <p className="text-xs text-muted">Fee {formatMoney(Number(r.fee_amount), r.currency)}</p>
                      ) : null}
                    </button>
                  )
                })}
              </div>

              {selectedRetainer ? (
                <>
                  <RetainerMonthlyPanel firmId={firmId} retainerId={selectedRetainer.id} />
                  <RegisterDetailTable rows={filteredRows} selectedId={selectedRetainerId} onSelect={selectRetainer} />
                </>
              ) : (
                <p className="p-8 text-center text-sm text-muted">
                  Select an agreement card to see details and apply time from the desk.
                </p>
              )}
            </>
          )}
        </section>
      </div>

      <p className="text-xs text-muted">Retainer fee recognition and tax treatment require firm policy — hours tracking only in this MVP.</p>
    </div>
  )
}

type RetainerPeriodSummary = {
  period_month: string
  included_hours: number
  rollover_in_hours: number
  hours_used: number
  rollover_out_hours: number
  expiring_rollover_hours: number
  rollover_months: number
}

function parseRetainerPeriodSummary(raw: unknown): RetainerPeriodSummary | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const period = typeof o.period_month === 'string' ? o.period_month : ''
  if (!period) return null
  return {
    period_month: period,
    included_hours: Number(o.included_hours) || 0,
    rollover_in_hours: Number(o.rollover_in_hours) || 0,
    hours_used: Number(o.hours_used) || 0,
    rollover_out_hours: Number(o.rollover_out_hours) || 0,
    expiring_rollover_hours: Number(o.expiring_rollover_hours) || 0,
    rollover_months: Number(o.rollover_months) || 0,
  }
}

function useRetainerPeriodSummary(firmId: string, retainerId: string) {
  return useQuery({
    queryKey: ['retainer-period-summary', firmId, retainerId],
    enabled: Boolean(firmId && retainerId),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_retainer_period_summary', {
        p_firm_id: firmId,
        p_retainer_id: retainerId,
      })
      if (error) throw error
      return parseRetainerPeriodSummary(data)
    },
  })
}

function formatPeriodMonth(ymd: string): string {
  const d = new Date(`${ymd}T12:00:00`)
  if (Number.isNaN(d.getTime())) return ymd
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

function SelectedRetainerSummary({ firmId, retainer }: { firmId: string; retainer: RetainerRow }) {
  const periodQuery = useRetainerPeriodSummary(firmId, retainer.id)
  const summary = periodQuery.data
  const allowance = summary
    ? summary.included_hours + summary.rollover_in_hours
    : Number(retainer.included_hours) + Number(retainer.rollover_hours)
  const used = summary ? summary.hours_used : Number(retainer.hours_used)
  const remaining = allowance - used
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm">
      <p className="text-[10px] uppercase tracking-wider text-white/60">
        Selected · {summary?.period_month ? formatPeriodMonth(summary.period_month) : 'This month'}
      </p>
      <p className="font-medium text-[#f4f2ed]">{retainer.title}</p>
      <p className="text-lg font-semibold tabular-nums">
        {remaining.toFixed(2)}h <span className="text-sm font-normal text-white/70">left this month</span>
      </p>
      {summary && summary.expiring_rollover_hours > 0 ? (
        <p className="mt-1 text-xs text-amber-200/90">
          {summary.expiring_rollover_hours.toFixed(2)}h rollover expiring (policy {summary.rollover_months} mo.)
        </p>
      ) : null}
    </div>
  )
}

function RetainerMonthlyPanel({ firmId, retainerId }: { firmId: string; retainerId: string }) {
  const periodQuery = useRetainerPeriodSummary(firmId, retainerId)
  const summary = periodQuery.data
  if (periodQuery.isLoading) {
    return <p className="border-t border-border/60 p-4 text-sm text-muted">Loading monthly balance…</p>
  }
  if (!summary) return null
  const allowance = summary.included_hours + summary.rollover_in_hours
  const remaining = allowance - summary.hours_used
  return (
    <div className="border-t border-border/60 bg-warm-ivory/20 p-4">
      <p className="text-sm font-medium text-midnight-navy">Monthly tracking — {formatPeriodMonth(summary.period_month)}</p>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Included" value={`${summary.included_hours.toFixed(2)}h`} />
        <Metric label="Rollover in" value={`${summary.rollover_in_hours.toFixed(2)}h`} />
        <Metric label="Used" value={`${summary.hours_used.toFixed(2)}h`} />
        <Metric label="Remaining" value={`${remaining.toFixed(2)}h`} highlight={remaining <= 0} />
        <Metric label="Rollover out" value={`${summary.rollover_out_hours.toFixed(2)}h`} />
        <Metric label="Expiring rollover" value={`${summary.expiring_rollover_hours.toFixed(2)}h`} />
      </dl>
    </div>
  )
}

function Metric({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="rounded-lg border border-border/60 bg-surface/80 px-3 py-2">
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</dt>
      <dd className={cn('mt-0.5 font-semibold tabular-nums text-midnight-navy', highlight && 'text-warning')}>{value}</dd>
    </div>
  )
}

function UtilizationBar({ pct }: { pct: number }) {
  return (
    <div className="space-y-1">
      <div className="h-2 w-full overflow-hidden rounded-full bg-warm-ivory">
        <span
          className={cn('block h-full rounded-full transition-all', pct >= 90 ? 'bg-warning' : 'bg-slate-teal')}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

function UtilizationMeta({ used, allowance, remaining }: { used: number; allowance: number; remaining: number }) {
  return (
    <p className="text-sm tabular-nums text-midnight-navy">
      <span className="font-semibold">{used.toFixed(2)}</span>
      <span className="text-muted"> / {allowance.toFixed(2)}h used</span>
      <span className="text-muted"> · </span>
      <span className={cn('font-medium', remaining <= 0 ? 'text-warning' : 'text-slate-teal')}>{remaining.toFixed(2)}h left</span>
    </p>
  )
}

function RegisterDetailTable({
  rows,
  selectedId,
  onSelect,
}: {
  rows: RetainerRow[]
  selectedId: string
  onSelect: (id: string) => void
}) {
  return (
    <div className="min-h-0 flex-1 overflow-x-auto">
      <div className="ledger-toolbar border-t-0">
        <span className="text-sm font-medium text-midnight-navy">Detail table</span>
        <span className="text-xs text-muted">Click a row to focus allocation</span>
      </div>
      <table className="data-table">
        <thead>
          <tr>
            <th>Matter</th>
            <th>Period</th>
            <th className="text-right">Used / allowance</th>
            <th className="text-right">Fee</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const allowance = Number(r.included_hours) + Number(r.rollover_hours)
            const used = Number(r.hours_used)
            const selected = r.id === selectedId
            return (
              <tr
                key={r.id}
                className={cn('cursor-pointer', selected && 'bg-slate-teal/8')}
                onClick={() => onSelect(r.id)}
              >
                <td className="font-medium text-slate-teal">{r.matters?.reference_number ?? '—'}</td>
                <td>
                  <span className="font-medium">{r.title}</span>
                  <span className="mt-0.5 block text-xs text-muted">
                    {r.start_date}
                    {r.end_date ? ` → ${r.end_date}` : ' · open'}
                  </span>
                </td>
                <td className="text-right tabular-nums">
                  {used.toFixed(2)} / {allowance.toFixed(2)}h
                </td>
                <td className="text-right tabular-nums">
                  {r.fee_amount != null ? formatMoney(Number(r.fee_amount), r.currency) : '—'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function FormSection({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-2', className)}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-teal">{title}</p>
      {children}
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <Label className="mb-1 block text-xs font-medium text-midnight-navy/80">{label}</Label>
      {children}
    </div>
  )
}