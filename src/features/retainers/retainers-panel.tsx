import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, Hourglass, ListFilter, Plus, Timer, Trash2 } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MatterSelect } from '@/components/ui/matter-select'
import { Select } from '@/components/ui/select'
import { EmptyState } from '@/components/layout/empty-state'
import { CurrencyFilter } from '@/components/ui/currency-filter'
import { useFirm } from '@/features/firms/firm-provider'
import { normalizeCurrencyCode } from '@/lib/currencies'
import { uniqueCurrencyCodes } from '@/lib/currency-aggregate'
import { formatMoney } from '@/lib/money'
import { formatUserError } from '@/lib/user-messages'
import {
  fetchRetainerAgreements,
  fetchRetainerCurrentBalances,
  type RetainerAgreementListRow,
  type RetainerBalanceRow,
} from '@/features/retainers/retainer-agreements-api'
import { fetchMatterClientBillingDefaults, fetchMatterOptions } from '@/features/matters/matter-options'
import { formatMatterBrief } from '@/lib/matter-label'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

type RetainerRow = RetainerAgreementListRow
type Balance = RetainerBalanceRow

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
    overage_hourly_rate: '',
  }))

  const retainersQuery = useQuery({
    queryKey: ['retainer-agreements', firmId],
    enabled: hasPermission('retainer.read'),
    queryFn: () => fetchRetainerAgreements(firmId),
  })

  const balancesQuery = useQuery({
    queryKey: ['retainer-balances', firmId],
    enabled: hasPermission('retainer.read'),
    queryFn: () => fetchRetainerCurrentBalances(firmId),
  })

  const mattersQuery = useQuery({
    queryKey: ['retainer-matter-options', firmId],
    enabled: hasPermission('retainer.create'),
    queryFn: () => fetchMatterOptions(firmId, 300),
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

  const hiddenByCurrency = useMemo(() => {
    const cur = normalizeCurrencyCode(currencyFilter)
    return (retainersQuery.data ?? []).filter((r) => normalizeCurrencyCode(r.currency) !== cur).length
  }, [retainersQuery.data, currencyFilter])

  const selectedRetainer = useMemo(
    () => rows.find((r) => r.id === selectedRetainerId) ?? null,
    [rows, selectedRetainerId],
  )

  const refreshAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['retainer-agreements', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['retainer-balances', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['retainer-ledger', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['retainer-period-summary', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['firm-recurring-retainers', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['firm-retainer-balance-report', firmId] })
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
    const overageRateRaw = form.overage_hourly_rate.trim()
    const overageRate = overageRateRaw ? Number(overageRateRaw) : null
    const { data, error: cErr } = await supabase.rpc('create_retainer_agreement', {
      p_firm_id: firmId,
      p_matter_id: form.matter_id,
      p_title: form.title.trim(),
      p_included_hours: hours,
      p_fee_amount: fee,
      p_start_date: form.start_date,
      p_rollover_hours: Number(form.rollover_hours) || 0,
      p_rollover_months: Number(form.rollover_months) || 0,
      p_overage_hourly_rate:
        overageRate != null && Number.isFinite(overageRate) && overageRate > 0 ? overageRate : null,
    })
    setBusy(false)
    if (cErr) setError(formatUserError(cErr, 'Could not create the retainer agreement.'))
    else {
      const newId = data ? String(data) : ''
      setForm((s) => ({ ...s, title: '', fee_amount: '', rollover_hours: '0' }))
      await refreshAll()
      if (newId) {
        setSelectedRetainerId(newId)
        const { data: created } = await supabase
          .from('retainer_agreements')
          .select('currency, status')
          .eq('id', newId)
          .maybeSingle()
        if (created?.currency) {
          setCurrencyFilter(normalizeCurrencyCode(created.currency))
        }
        if (created?.status && created.status !== 'active') {
          setStatusFilter('all')
        }
      }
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
            first. When no hours are left, overage time is billed at the hourly rate you set (or the client standard rate
            in Billing).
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

      <div
        className={cn(
          'flex min-w-0 flex-col gap-6',
          showSidebar && 'xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] xl:items-start xl:gap-8',
        )}
      >
        {showSidebar ? (
          <aside className="composer-aside composer-aside--retainers order-2 min-w-0 space-y-4 xl:order-2 xl:sticky xl:top-4 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto xl:self-start">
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
                <MatterSelect
                  matters={mattersQuery.data ?? []}
                  value={form.matter_id}
                  onChange={(matterId) => setForm((s) => ({ ...s, matter_id: matterId }))}
                />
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
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
              <Field label="Hourly rate after hours used up">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="e.g. 5000"
                  value={form.overage_hourly_rate}
                  onChange={(e) => setForm((s) => ({ ...s, overage_hourly_rate: e.target.value }))}
                />
                <p className="mt-1 text-[11px] text-muted">
                  Applies when included and rollover hours are exhausted. Leave blank to use the client standard rate on
                  draft billing.
                </p>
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

        <section
          className={cn(
            'ledger-frame order-1 flex min-h-[360px] min-w-0 flex-col',
            showSidebar && 'xl:order-1 xl:min-w-0',
          )}
        >
          <div className="ledger-frame__bar">
            <span className="font-display text-base font-semibold">Agreements</span>
            <Badge className="border-white/20 bg-white/10 font-normal text-[#f4f2ed]">{filteredRows.length} shown</Badge>
          </div>

          {hiddenByCurrency > 0 ? (
            <Alert variant="info" className="mx-4 mt-4">
              {hiddenByCurrency} agreement{hiddenByCurrency === 1 ? '' : 's'} use a different billing currency. Change the
              currency filter above to show them.
            </Alert>
          ) : null}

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
              <div className="grid grid-cols-1 gap-3 border-b border-border/60 p-3 sm:grid-cols-2 sm:p-4 2xl:grid-cols-3">
                {filteredRows.map((r) => {
                  const active = selectedRetainerId === r.id
                  const b = balanceById.get(r.id)
                  const allowance = b ? num(b.included_hours) + num(b.rollover_in_hours) : num(r.included_hours)
                  const used = b ? num(b.hours_used) : 0
                  const remaining = b ? num(b.remaining_hours) : allowance
                  const pct = allowance > 0 ? Math.min(100, (used / allowance) * 100) : 0
                  return (
                    <RetainerAgreementCard
                      key={r.id}
                      active={active}
                      matterLabel={formatMatterBrief(r.matters)}
                      title={r.title}
                      status={r.status}
                      pct={pct}
                      used={used}
                      allowance={allowance}
                      remaining={remaining}
                      rolloverInHours={b ? num(b.rollover_in_hours) : 0}
                      rolloverMonths={num(r.rollover_months)}
                      expiringHours={b ? num(b.expiring_hours) : 0}
                      feeAmount={r.fee_amount}
                      overageRate={r.overage_hourly_rate}
                      currency={r.currency}
                      onSelect={() => setSelectedRetainerId(r.id)}
                    />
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
                      onDeleted={() => {
                        setSelectedRetainerId('')
                        void refreshAll()
                      }}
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
  const clientBillingQuery = useQuery({
    queryKey: ['retainer-matter-billing', firmId, retainer.matter_id],
    queryFn: () => fetchMatterClientBillingDefaults(firmId, retainer.matter_id),
  })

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
  const overageH = num(current.overage_hours)
  const agreementRate =
    retainer.overage_hourly_rate != null && Number(retainer.overage_hourly_rate) > 0
      ? Number(retainer.overage_hourly_rate)
      : null
  const clientRate = clientBillingQuery.data?.defaultHourlyRate ?? null
  const effectiveOverageRate = agreementRate ?? (clientRate != null && clientRate > 0 ? clientRate : null)
  const overageAmount =
    overageH > 0 && effectiveOverageRate != null
      ? Math.round(overageH * effectiveOverageRate * 100) / 100
      : null

  return (
    <div className="min-w-0 border-t border-border/60 bg-warm-ivory/20 p-3 sm:p-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-baseline sm:justify-between sm:gap-2">
        <p className="text-sm font-medium leading-snug text-midnight-navy break-words">
          {retainer.title} — {formatPeriodMonth(current.period_month)}
        </p>
        <p className="shrink-0 text-xs text-muted">{rolloverLabel(num(retainer.rollover_months))}</p>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:text-sm lg:grid-cols-4">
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
        {effectiveOverageRate != null ? (
          <Metric
            label="Overage rate / hr"
            value={formatMoney(effectiveOverageRate, retainer.currency)}
            highlight={overageH > 0}
          />
        ) : null}
      </dl>
      {effectiveOverageRate != null && num(current.remaining_hours) <= 0 ? (
        <p className="mt-2 text-xs text-muted">
          No retainer hours left this month — additional billable time uses{' '}
          <strong className="text-midnight-navy">{formatMoney(effectiveOverageRate, retainer.currency)}</strong> / hr
          {agreementRate == null && clientRate != null ? ' (client standard rate)' : ''}.
        </p>
      ) : null}
      {overageH > 0 ? (
        <p className="mt-3 text-xs font-medium text-warning">
          {overageH.toFixed(2)}h used beyond the available allowance this month
          {overageAmount != null ? ` · about ${formatMoney(overageAmount, retainer.currency)} at overage rate` : ''}.
        </p>
      ) : null}

      <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-slate-teal">Month by month</p>
      <p className="mt-1 text-[11px] text-muted md:hidden">Swipe sideways to see all columns.</p>
      <div className="retainer-ledger-scroll mt-2 max-w-full rounded-lg border border-border/60 bg-surface">
        <table className="data-table data-table--retainer-ledger">
          <thead>
            <tr>
              <th className="min-w-[7.5rem]">Month</th>
              <th className="hidden text-right sm:table-cell">Included</th>
              <th className="hidden text-right md:table-cell">Rollover in</th>
              <th className="text-right">Used</th>
              <th className="text-right">Left</th>
              <th className="hidden text-right lg:table-cell">Expired</th>
              <th className="hidden text-right lg:table-cell">Carried</th>
            </tr>
          </thead>
          <tbody>
            {ledger.map((row, i) => (
              <tr key={row.period_month}>
                <td className="font-medium text-midnight-navy">
                  <span className="block leading-tight">{formatPeriodMonth(row.period_month)}</span>
                  {i === 0 ? <span className="text-[10px] font-semibold text-slate-teal">current</span> : null}
                </td>
                <td className="hidden text-right tabular-nums sm:table-cell">{h(row.included_hours)}</td>
                <td className="hidden text-right tabular-nums md:table-cell">{h(row.rollover_in_hours)}</td>
                <td className="text-right tabular-nums">{h(row.hours_used)}</td>
                <td className="text-right tabular-nums">{h(row.remaining_hours)}</td>
                <td
                  className={cn(
                    'hidden text-right tabular-nums lg:table-cell',
                    num(row.expiring_hours) > 0 && 'text-warning',
                  )}
                >
                  {i === 0 ? `${h(row.expiring_hours)}` : h(row.expiring_hours)}
                </td>
                <td className="hidden text-right tabular-nums lg:table-cell">{h(row.rollover_out_hours)}</td>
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
  onDeleted,
}: {
  firmId: string
  retainer: RetainerRow
  onSaved: () => Promise<void>
  onDeleted: () => void
}) {
  const [title, setTitle] = useState(retainer.title)
  const [hours, setHours] = useState(String(retainer.included_hours))
  const [fee, setFee] = useState(retainer.fee_amount != null ? String(retainer.fee_amount) : '')
  const [months, setMonths] = useState(String(retainer.rollover_months ?? 0))
  const [endDate, setEndDate] = useState(retainer.end_date ?? '')
  const [overageRate, setOverageRate] = useState(
    retainer.overage_hourly_rate != null ? String(retainer.overage_hourly_rate) : '',
  )
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    setMsg(null)
    setTitle(retainer.title)
    setHours(String(retainer.included_hours))
    setFee(retainer.fee_amount != null ? String(retainer.fee_amount) : '')
    setMonths(String(retainer.rollover_months ?? 0))
    setEndDate(retainer.end_date ?? '')
    setOverageRate(retainer.overage_hourly_rate != null ? String(retainer.overage_hourly_rate) : '')
  }, [retainer])

  const save = async () => {
    const hrs = Number(hours)
    if (!Number.isFinite(hrs) || hrs <= 0) {
      setMsg({ ok: false, text: 'Enter valid monthly included hours.' })
      return
    }
    setBusy(true)
    setMsg(null)
    const overageParsed = overageRate.trim() ? Number(overageRate) : null
    const { error } = await supabase.rpc('update_retainer_agreement', {
      p_firm_id: firmId,
      p_retainer_id: retainer.id,
      p_title: title,
      p_included_hours: hrs,
      p_fee_amount: fee ? Number(fee) : null,
      p_rollover_months: Number(months) || 0,
      p_end_date: endDate || null,
      p_overage_hourly_rate:
        overageParsed != null && Number.isFinite(overageParsed) && overageParsed > 0 ? overageParsed : null,
    })
    setBusy(false)
    if (error) setMsg({ ok: false, text: formatUserError(error, 'Could not update the agreement.') })
    else {
      setMsg({ ok: true, text: 'Agreement updated. Balances recalculated.' })
      await onSaved()
    }
  }

  const remove = async () => {
    if (
      !window.confirm(
        'Delete this retainer agreement permanently? Linked hour tracking for this agreement will be removed. Billable time entries on the matter are not deleted.',
      )
    ) {
      return
    }
    setBusy(true)
    setMsg(null)
    const { error } = await supabase.rpc('delete_retainer_agreement', {
      p_firm_id: firmId,
      p_retainer_id: retainer.id,
    })
    setBusy(false)
    if (error) setMsg({ ok: false, text: formatUserError(error, 'Could not delete the agreement.') })
    else onDeleted()
  }

  return (
    <div className="border-t border-border/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-teal">Agreement terms</p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-deep-burgundy hover:bg-deep-burgundy/10 hover:text-deep-burgundy"
          loading={busy}
          onClick={() => void remove()}
        >
          <Trash2 className="h-4 w-4" /> Delete agreement
        </Button>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
        <Field label="Hourly rate after hours used up">
          <Input
            type="number"
            min="0"
            step="0.01"
            placeholder="Client standard rate if blank"
            value={overageRate}
            onChange={(e) => setOverageRate(e.target.value)}
          />
        </Field>
        <Field label="End date (optional)">
          <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </Field>
        <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-3">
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
    <div className="min-w-0 rounded-lg border border-border/60 bg-surface/80 px-2.5 py-2 sm:px-3">
      <dt className="text-[9px] font-semibold uppercase leading-snug tracking-wide text-muted sm:text-[10px] sm:tracking-wider">
        {label}
      </dt>
      <dd className={cn('mt-0.5 text-sm font-semibold tabular-nums text-midnight-navy', highlight && 'text-warning')}>
        {value}
      </dd>
    </div>
  )
}

function RetainerAgreementCard({
  active,
  matterLabel,
  title,
  status,
  pct,
  used,
  allowance,
  remaining,
  rolloverInHours,
  rolloverMonths,
  expiringHours,
  feeAmount,
  overageRate,
  currency,
  onSelect,
}: {
  active: boolean
  matterLabel: string
  title: string
  status: string
  pct: number
  used: number
  allowance: number
  remaining: number
  rolloverInHours: number
  rolloverMonths: number
  expiringHours: number
  feeAmount: number | null
  overageRate: number | null
  currency: string
  onSelect: () => void
}) {
  const hasFee = feeAmount != null && Number(feeAmount) > 0
  const hasOverage = overageRate != null && Number(overageRate) > 0

  return (
    <button
      type="button"
      className={cn('retainer-agreement-card', active && 'retainer-agreement-card--active')}
      onClick={onSelect}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          className={cn(
            'shrink-0 capitalize',
            status === 'active'
              ? 'border-success/30 bg-success/10 text-success'
              : 'border-border bg-warm-ivory text-muted',
          )}
        >
          {status}
        </Badge>
        <span className="text-[10px] font-medium uppercase tracking-wide text-muted">{currency}</span>
      </div>

      <div className="min-w-0 text-left">
        <p className="line-clamp-2 text-xs font-medium leading-snug text-slate-teal">{matterLabel}</p>
        <p className="mt-1 line-clamp-2 text-sm font-semibold leading-snug text-midnight-navy">{title}</p>
      </div>

      <UtilizationBar pct={pct} />
      <UtilizationMeta used={used} allowance={allowance} remaining={remaining} />

      <div className="space-y-1 border-t border-border/50 pt-2 text-left text-xs text-muted">
        <p>
          {rolloverInHours > 0 ? `${rolloverInHours.toFixed(1)}h rollover in · ` : ''}
          {rolloverLabel(rolloverMonths)}
        </p>
        {expiringHours > 0 ? (
          <p className="font-medium text-warning">{expiringHours.toFixed(1)}h expire end of month</p>
        ) : null}
        {hasFee || hasOverage ? (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {hasFee ? (
              <span className="rounded-md bg-warm-ivory/80 px-2 py-0.5 tabular-nums text-midnight-navy">
                Fee {formatMoney(Number(feeAmount), currency)}/mo
              </span>
            ) : null}
            {hasOverage ? (
              <span className="rounded-md bg-warm-ivory/80 px-2 py-0.5 tabular-nums text-midnight-navy">
                Overage {formatMoney(Number(overageRate), currency)}/hr
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
    </button>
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
    <div className="grid grid-cols-2 gap-2 text-xs tabular-nums sm:text-sm">
      <div className="rounded-md bg-warm-ivory/60 px-2 py-1.5">
        <p className="text-[10px] font-medium uppercase text-muted">Used</p>
        <p className="font-semibold text-midnight-navy">
          {used.toFixed(1)}
          <span className="font-normal text-muted"> / {allowance.toFixed(1)}h</span>
        </p>
      </div>
      <div
        className={cn(
          'rounded-md px-2 py-1.5',
          remaining <= 0 ? 'bg-warning/10' : 'bg-slate-teal/8',
        )}
      >
        <p className="text-[10px] font-medium uppercase text-muted">Left</p>
        <p className={cn('font-semibold', remaining <= 0 ? 'text-warning' : 'text-slate-teal')}>
          {remaining.toFixed(1)}h
        </p>
      </div>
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
