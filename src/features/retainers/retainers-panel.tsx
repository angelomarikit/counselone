import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, Hourglass, ListFilter, Plus, Timer } from 'lucide-react'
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
import { formatUserError } from '@/lib/user-messages'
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
  opening_rollover_hours: number
  rollover_months: number
  start_date: string
  end_date: string | null
  status: string
  matters?: { reference_number: string; title: string } | null
}

type Balance = {
  retainer_id: string
  period_month: string
  included_hours: number
  rollover_in_hours: number
  hours_used: number
  remaining_hours: number
  overage_hours: number
  rollover_out_hours: number
  expiring_hours: number
  expiring_next_month_hours: number
}

type LedgerRow = {
  period_month: string
  included_hours: number
  rollover_in_hours: number
  hours_used: number
  used_from_rollover: number
  used_from_current: number
  overage_hours: number
  remaining_hours: number
  rollover_out_hours: number
  expiring_hours: number
  expiring_next_month_hours: number
}

type StatusFilter = 'all' | 'active' | 'inactive'

const ROLLOVER_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 9, 12, 18, 24, 36]

const num = (v: unknown) => Number(v) || 0
const h = (v: unknown) => `${num(v).toFixed(2)}h`

function rolloverLabel(months: number) {
  if (!months) return 'No rollover'
  return `Rolls over ${months} month${months === 1 ? '' : 's'}`
}

function formatPeriodMonth(ymd: string): string {
  const d = new Date(`${ymd}T12:00:00`)
  if (Number.isNaN(d.getTime())) return ymd
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

export function RetainersPanel({ firmId }: { firmId: string }) {
  const queryClient = useQueryClient()
  const { firm, hasPermission } = useFirm()
  const defaultCurrency = normalizeCurrencyCode(firm?.default_currency)
  const [currencyFilter, setCurrencyFilter] = useState(defaultCurrency)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active')
  const [selectedRetainerId, setSelectedRetainerId] = useState('')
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
        .select(
          'id, matter_id, title, currency, fee_amount, included_hours, hours_used, rollover_hours, opening_rollover_hours, rollover_months, start_date, end_date, status',
        )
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

  const balancesQuery = useQuery({
    queryKey: ['retainer-balances', firmId],
    enabled: hasPermission('retainer.read'),
    queryFn: async () => {
      const { data, error: qErr } = await supabase.rpc('get_retainer_current_balances', { p_firm_id: firmId })
      if (qErr) throw qErr
      return (data ?? []) as Balance[]
    },
  })

  const mattersQuery = useQuery({
    queryKey: ['retainer-matter-options', firmId],
    enabled: hasPermission('retainer.create'),
    queryFn: async () => {
      const { data } = await supabase
        .from('matters')
        .select('id, reference_number, title')
        .eq('firm_id', firmId)
        .order('reference_number', { ascending: false })
        .limit(300)
      return data ?? []
    },
  })

  const rows = retainersQuery.data ?? []
  const balanceById = useMemo(() => {
    const m = new Map<string, Balance>()
    for (const b of balancesQuery.data ?? []) m.set(b.retainer_id, b)
    return m
  }, [balancesQuery.data])

  const stats = useMemo(() => {
    const list = retainersQuery.data ?? []
    const cur = normalizeCurrencyCode(currencyFilter)
    const inCurrency = list.filter((r) => normalizeCurrencyCode(r.currency) === cur)
    const activeList = inCurrency.filter((r) => r.status === 'active')
    const remaining = activeList.reduce((s, r) => s + num(balanceById.get(r.id)?.remaining_hours), 0)
    const expiring = activeList.reduce((s, r) => s + num(balanceById.get(r.id)?.expiring_hours), 0)
    return {
      active: activeList.length,
      total: inCurrency.length,
      remaining,
      expiring,
      currencies: uniqueCurrencyCodes(list, (r) => r.currency),
    }
  }, [retainersQuery.data, currencyFilter, balanceById])

  const filteredRows = useMemo(() => {
    const list = retainersQuery.data ?? []
    const cur = normalizeCurrencyCode(currencyFilter)
    const scoped = list.filter((r) => normalizeCurrencyCode(r.currency) === cur)
    if (statusFilter === 'all') return scoped
    if (statusFilter === 'active') return scoped.filter((r) => r.status === 'active')
    return scoped.filter((r) => r.status !== 'active')
  }, [retainersQuery.data, statusFilter, currencyFilter])

  const selectedRetainer = useMemo(
    () => rows.find((r) => r.id === selectedRetainerId) ?? null,
    [rows, selectedRetainerId],
  )

  const refreshAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['retainer-agreements', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['retainer-balances', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['retainer-ledger', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['retainer-period-summary', firmId] })
  }

  const createRetainer = async () => {
    const hours = Number(form.included_hours)
    const fee = form.fee_amount ? Number(form.fee_amount) : undefined
    if (!form.matter_id || !form.title.trim()) {
      setError('Choose a matter and enter an agreement title.')
      return
    }
    if (!Number.isFinite(hours) || hours <= 0) {
      setError('Enter the monthly included hours.')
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
    if (cErr) setError(formatUserError(cErr, 'Could not create the retainer agreement.'))
    else {
      setForm((s) => ({ ...s, title: '', fee_amount: '', rollover_hours: '0' }))
      await refreshAll()
      if (data) setSelectedRetainerId(String(data))
    }
  }

  const showSidebar = hasPermission('retainer.create')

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
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/70">
                Hours left this month
              </p>
              <p className="mt-1 font-display text-3xl font-semibold tracking-tight tabular-nums">
                {stats.remaining.toFixed(2)}h
              </p>
              <p className="mt-1 text-sm text-white/75">
                Across {stats.active} active agreement{stats.active === 1 ? '' : 's'}
                {stats.expiring > 0 ? ` · ${stats.expiring.toFixed(2)}h expiring at month end` : ''}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm">
              <p className="text-[10px] uppercase tracking-wider text-white/60">Register</p>
              <p className="text-lg font-semibold tabular-nums">
                {stats.total} agreement{stats.total === 1 ? '' : 's'}
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-col justify-center gap-2 rounded-[var(--radius-panel)] border border-dashed border-border/90 bg-surface/80 px-4 py-3 lg:max-w-xs">
          <p className="text-xs font-medium text-muted-gold">How retainers work</p>
          <p className="flex items-start gap-2 text-sm text-midnight-navy">
            <Timer className="mt-0.5 h-4 w-4 shrink-0 text-slate-teal" aria-hidden />
            Billable time logged on the matter counts against the retainer automatically. Oldest rollover hours are used
            first.
          </p>
        </div>
      </div>

      <div className="workflow-pipeline flex flex-wrap items-center gap-2 rounded-[var(--radius-panel)] border border-border/70 bg-warm-ivory/40 px-4 py-2.5 text-xs">
        <span className="workflow-pipeline__step">1 · Create agreement</span>
        <span className="text-slate-teal/70">→</span>
        <span className="workflow-pipeline__step">2 · Log billable time on the matter</span>
        <span className="text-slate-teal/70">→</span>
        <span className="workflow-pipeline__step">3 · Track monthly, rollover &amp; expiring hours</span>
      </div>

      {!showSidebar ? (
        <Alert variant="info">
          Your role cannot create retainer agreements. Ask the firm owner to enable the retainer permission.
        </Alert>
      ) : null}

      <div className={cn('grid gap-6', showSidebar && 'xl:grid-cols-[minmax(300px,360px)_1fr]')}>
        {showSidebar ? (
          <aside className="composer-aside composer-aside--retainers space-y-4 xl:sticky xl:top-4 xl:order-2 xl:self-start">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-teal/15 text-midnight-navy">
                <FileText className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-lg font-semibold text-midnight-navy">New retainer agreement</h2>
                <p className="text-xs text-muted">Set monthly hours and how long unused hours roll over</p>
              </div>
            </div>

            <FormSection title="Agreement">
              <Field label="Matter (client)">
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
                <Input
                  placeholder="e.g. Monthly corporate advisory"
                  value={form.title}
                  onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))}
                />
              </Field>
            </FormSection>

            <FormSection title="Hours & rollover">
              <div className="grid grid-cols-2 gap-2">
                <Field label="Included hours / month">
                  <Input
                    type="number"
                    min="0.25"
                    step="0.25"
                    value={form.included_hours}
                    onChange={(e) => setForm((s) => ({ ...s, included_hours: e.target.value }))}
                  />
                </Field>
                <Field label="Rollover period">
                  <Select
                    value={form.rollover_months}
                    onChange={(e) => setForm((s) => ({ ...s, rollover_months: e.target.value }))}
                  >
                    {ROLLOVER_OPTIONS.map((m) => (
                      <option key={m} value={String(m)}>
                        {m === 0 ? 'No rollover' : `${m} month${m === 1 ? '' : 's'}`}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <p className="text-xs text-muted">
                Unused hours stay usable for this many months after the month they were included, then expire. Set
                per client — e.g. 3 months for Client A, 2 months for Client B.
              </p>
              <Field label="Opening rollover hours (optional)">
                <Input
                  type="number"
                  min="0"
                  step="0.25"
                  value={form.rollover_hours}
                  onChange={(e) => setForm((s) => ({ ...s, rollover_hours: e.target.value }))}
                />
              </Field>
              <Field label="Monthly retainer fee (optional)">
                <Input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={form.fee_amount}
                  onChange={(e) => setForm((s) => ({ ...s, fee_amount: e.target.value }))}
                />
              </Field>
              <Field label="Start date">
                <Input
                  type="date"
                  value={form.start_date}
                  onChange={(e) => setForm((s) => ({ ...s, start_date: e.target.value }))}
                />
              </Field>
            </FormSection>
            <Button type="button" className="w-full" loading={busy} onClick={() => void createRetainer()}>
              <Plus className="h-4 w-4" /> Create agreement
            </Button>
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
                description="Choose a matter, set the monthly hours and the rollover period, then click Create agreement."
              />
            </div>
          ) : !filteredRows.length ? (
            <p className="p-8 text-center text-sm text-muted">No agreements match this filter.</p>
          ) : (
            <>
              <div className="grid gap-3 border-b border-border/60 p-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredRows.map((r) => {
                  const active = selectedRetainerId === r.id
                  const b = balanceById.get(r.id)
                  const allowance = b ? num(b.included_hours) + num(b.rollover_in_hours) : num(r.included_hours)
                  const used = b ? num(b.hours_used) : 0
                  const remaining = b ? num(b.remaining_hours) : allowance
                  const pct = allowance > 0 ? Math.min(100, (used / allowance) * 100) : 0
                  return (
                    <button
                      key={r.id}
                      type="button"
                      className={cn('retainer-agreement-card', active && 'retainer-agreement-card--active')}
                      onClick={() => setSelectedRetainerId(r.id)}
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
                      <p className="text-xs text-muted">
                        {b ? `${num(b.rollover_in_hours).toFixed(2)}h rollover in · ` : ''}
                        {rolloverLabel(num(r.rollover_months))}
                      </p>
                      {b && num(b.expiring_hours) > 0 ? (
                        <p className="text-xs font-medium text-warning">
                          {num(b.expiring_hours).toFixed(2)}h expire at end of this month
                        </p>
                      ) : null}
                      {r.fee_amount != null ? (
                        <p className="text-xs text-muted">Fee {formatMoney(Number(r.fee_amount), r.currency)} / month</p>
                      ) : null}
                    </button>
                  )
                })}
              </div>

              {selectedRetainer ? (
                <>
                  <RetainerLedgerPanel firmId={firmId} retainer={selectedRetainer} />
                  {hasPermission('retainer.manage') ? (
                    <RetainerTermsEditor
                      key={selectedRetainer.id}
                      firmId={firmId}
                      retainer={selectedRetainer}
                      onSaved={refreshAll}
                    />
                  ) : null}
                </>
              ) : (
                <p className="p-8 text-center text-sm text-muted">
                  Select an agreement card to see the month-by-month rollover and expiring hours.
                </p>
              )}
            </>
          )}
        </section>
      </div>

      <p className="text-xs text-muted">
        Hours tracking only — retainer fee recognition and tax treatment follow your firm policy.
      </p>
    </div>
  )
}

function RetainerLedgerPanel({ firmId, retainer }: { firmId: string; retainer: RetainerRow }) {
  const ledgerQuery = useQuery({
    queryKey: ['retainer-ledger', firmId, retainer.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_retainer_ledger', {
        p_firm_id: firmId,
        p_retainer_id: retainer.id,
      })
      if (error) throw error
      return (data ?? []) as LedgerRow[]
    },
  })

  if (ledgerQuery.isLoading) {
    return <p className="border-t border-border/60 p-4 text-sm text-muted">Loading monthly balance…</p>
  }
  if (ledgerQuery.error) {
    return (
      <p className="border-t border-border/60 p-4 text-sm text-destructive">
        {formatUserError(ledgerQuery.error, 'Could not load the monthly balance.')}
      </p>
    )
  }
  const ledger = [...(ledgerQuery.data ?? [])].reverse()
  const current = ledger[0]
  if (!current) return null
  const allowance = num(current.included_hours) + num(current.rollover_in_hours)

  return (
    <div className="border-t border-border/60 bg-warm-ivory/20 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-midnight-navy">
          {retainer.title} — {formatPeriodMonth(current.period_month)}
        </p>
        <p className="text-xs text-muted">{rolloverLabel(num(retainer.rollover_months))}</p>
      </div>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="This month's hours" value={h(current.included_hours)} />
        <Metric label="Rollover from previous months" value={h(current.rollover_in_hours)} />
        <Metric label="Used so far" value={h(current.hours_used)} />
        <Metric label="Remaining" value={h(current.remaining_hours)} highlight={num(current.remaining_hours) <= 0} />
        <Metric label="Total available" value={h(allowance)} />
        <Metric label="Used from rollover" value={h(current.used_from_rollover)} />
        <Metric
          label="Expiring end of this month"
          value={h(current.expiring_hours)}
          highlight={num(current.expiring_hours) > 0}
        />
        <Metric label="Expiring end of next month" value={h(current.expiring_next_month_hours)} />
      </dl>
      {num(current.overage_hours) > 0 ? (
        <p className="mt-3 text-xs font-medium text-warning">
          {num(current.overage_hours).toFixed(2)}h used beyond the available allowance this month.
        </p>
      ) : null}

      <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-slate-teal">Month by month</p>
      <div className="mt-2 overflow-x-auto rounded-lg border border-border/60 bg-surface">
        <table className="data-table">
          <thead>
            <tr>
              <th>Month</th>
              <th className="text-right">Included</th>
              <th className="text-right">Rollover in</th>
              <th className="text-right">Used</th>
              <th className="text-right">Remaining</th>
              <th className="text-right">Expired</th>
              <th className="text-right">Carried over</th>
            </tr>
          </thead>
          <tbody>
            {ledger.map((row, i) => (
              <tr key={row.period_month}>
                <td className="font-medium text-midnight-navy">
                  {formatPeriodMonth(row.period_month)}
                  {i === 0 ? <span className="ml-2 text-xs text-slate-teal">current</span> : null}
                </td>
                <td className="text-right tabular-nums">{h(row.included_hours)}</td>
                <td className="text-right tabular-nums">{h(row.rollover_in_hours)}</td>
                <td className="text-right tabular-nums">{h(row.hours_used)}</td>
                <td className="text-right tabular-nums">{h(row.remaining_hours)}</td>
                <td className={cn('text-right tabular-nums', num(row.expiring_hours) > 0 && 'text-warning')}>
                  {i === 0 ? `${h(row.expiring_hours)} (due)` : h(row.expiring_hours)}
                </td>
                <td className="text-right tabular-nums">{h(row.rollover_out_hours)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function RetainerTermsEditor({
  firmId,
  retainer,
  onSaved,
}: {
  firmId: string
  retainer: RetainerRow
  onSaved: () => Promise<void>
}) {
  const [title, setTitle] = useState(retainer.title)
  const [hours, setHours] = useState(String(retainer.included_hours))
  const [fee, setFee] = useState(retainer.fee_amount != null ? String(retainer.fee_amount) : '')
  const [months, setMonths] = useState(String(retainer.rollover_months ?? 0))
  const [endDate, setEndDate] = useState(retainer.end_date ?? '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    setMsg(null)
  }, [retainer.id])

  const save = async () => {
    const hrs = Number(hours)
    if (!Number.isFinite(hrs) || hrs <= 0) {
      setMsg({ ok: false, text: 'Enter valid monthly included hours.' })
      return
    }
    setBusy(true)
    setMsg(null)
    const { error } = await supabase.rpc('update_retainer_agreement', {
      p_firm_id: firmId,
      p_retainer_id: retainer.id,
      p_title: title,
      p_included_hours: hrs,
      p_fee_amount: fee ? Number(fee) : null,
      p_rollover_months: Number(months) || 0,
      p_end_date: endDate || null,
    })
    setBusy(false)
    if (error) setMsg({ ok: false, text: formatUserError(error, 'Could not update the agreement.') })
    else {
      setMsg({ ok: true, text: 'Agreement updated. Balances recalculated.' })
      await onSaved()
    }
  }

  return (
    <div className="border-t border-border/60 p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-teal">Agreement terms</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Title">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Included hours / month">
          <Input type="number" min="0.25" step="0.25" value={hours} onChange={(e) => setHours(e.target.value)} />
        </Field>
        <Field label="Rollover period">
          <Select value={months} onChange={(e) => setMonths(e.target.value)}>
            {[...new Set([...ROLLOVER_OPTIONS, Number(months) || 0])]
              .sort((a, b) => a - b)
              .map((m) => (
                <option key={m} value={String(m)}>
                  {m === 0 ? 'No rollover' : `${m} month${m === 1 ? '' : 's'}`}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Monthly fee">
          <Input type="number" step="0.01" value={fee} onChange={(e) => setFee(e.target.value)} />
        </Field>
        <Field label="End date (optional)">
          <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </Field>
        <div className="flex items-end">
          <Button type="button" loading={busy} onClick={() => void save()}>
            Save terms
          </Button>
        </div>
      </div>
      {msg ? <p className={cn('mt-2 text-xs', msg.ok ? 'text-success' : 'text-destructive')}>{msg.text}</p> : null}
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
      <span className="text-muted"> / {allowance.toFixed(2)}h this month</span>
      <span className="text-muted"> · </span>
      <span className={cn('font-medium', remaining <= 0 ? 'text-warning' : 'text-slate-teal')}>
        {remaining.toFixed(2)}h left
      </span>
    </p>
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
