import { type ReactNode, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Banknote, Clock, Download, FileText, PieChart as PieChartIcon, Search, Wallet } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CurrencyFilter } from '@/components/ui/currency-filter'
import { useFirm } from '@/features/firms/firm-provider'
import { normalizeCurrencyCode } from '@/lib/currencies'
import { uniqueCurrencyCodes } from '@/lib/currency-aggregate'
import { formatMoney } from '@/lib/money'
import { enrichMatterRowsWithClientCompany } from '@/features/matters/matter-options'
import { formatMatterBrief, formatMatterLabel, matterMatchesSearch } from '@/lib/matter-label'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

const CHART_COLORS = {
  navy: '#172B3A',
  gold: '#B89A62',
  teal: '#344B50',
  success: '#15803d',
  warning: '#b45309',
}

const BUCKET_COLORS: Record<string, string> = {
  time: CHART_COLORS.navy,
  expenses: CHART_COLORS.teal,
  ar: CHART_COLORS.warning,
  collected: CHART_COLORS.success,
}

const TOOLTIP_STYLE = {
  borderRadius: 8,
  border: '1px solid #e2e0db',
  boxShadow: '0 4px 12px rgba(23,43,58,0.08)',
}

type MatterRow = {
  id: string
  reference_number: string
  title: string
  clientCompanyName: string
  unbilledTime: number
  unbilledExpenses: number
  outstanding: number
  collected: number
  currency: string
}

type ReportPayload = {
  rows: MatterRow[]
  currencies: string[]
}

export function ReportsPanel({ firmId }: { firmId: string }) {
  const { hasPermission, firm } = useFirm()
  const defaultCurrency = normalizeCurrencyCode(firm?.default_currency)
  const [currencyFilter, setCurrencyFilter] = useState(defaultCurrency)
  const [exportMsg, setExportMsg] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [openOnly, setOpenOnly] = useState(false)

  const reportQuery = useQuery({
    queryKey: ['reports-matter-financials', firmId, currencyFilter],
    enabled: hasPermission('report.read'),
    queryFn: async (): Promise<ReportPayload> => {
      const currency = normalizeCurrencyCode(currencyFilter)
      const { data: matterRows, error: mErr } = await supabase
        .from('matters')
        .select('id, reference_number, title, client_contact_id')
        .eq('firm_id', firmId)
        .limit(200)
      if (mErr) throw mErr
      const matters = await enrichMatterRowsWithClientCompany(firmId, (matterRows ?? []) as {
        id: string
        reference_number: string
        title: string
        client_contact_id: string | null
      }[])

      const { data: timeRows } = await supabase
        .from('time_entries')
        .select('matter_id, amount, currency')
        .eq('firm_id', firmId)
        .eq('billable', true)
        .is('invoice_line_id', null)

      const { data: expenseRows } = await supabase
        .from('expenses')
        .select('matter_id, amount, currency')
        .eq('firm_id', firmId)
        .eq('billable', true)
        .eq('status', 'approved')
        .is('invoice_line_id', null)

      const { data: invoices } = await supabase
        .from('invoices')
        .select('matter_id, total, amount_paid, status, currency')
        .eq('firm_id', firmId)

      const currencies = [
        ...uniqueCurrencyCodes(timeRows ?? [], (t) => t.currency),
        ...uniqueCurrencyCodes(expenseRows ?? [], (e) => e.currency),
        ...uniqueCurrencyCodes(invoices ?? [], (i) => i.currency),
      ]
      const currencyOptions = [...new Set(currencies.map((c) => normalizeCurrencyCode(c)))].sort()

      const timeByMatter = new Map<string, number>()
      for (const t of timeRows ?? []) {
        if (normalizeCurrencyCode(t.currency) !== currency) continue
        timeByMatter.set(t.matter_id, (timeByMatter.get(t.matter_id) ?? 0) + Number(t.amount))
      }
      const expByMatter = new Map<string, number>()
      for (const e of expenseRows ?? []) {
        if (normalizeCurrencyCode(e.currency) !== currency) continue
        expByMatter.set(e.matter_id, (expByMatter.get(e.matter_id) ?? 0) + Number(e.amount))
      }
      const outByMatter = new Map<string, number>()
      const colByMatter = new Map<string, number>()
      for (const inv of invoices ?? []) {
        if (normalizeCurrencyCode(inv.currency) !== currency) continue
        colByMatter.set(inv.matter_id, (colByMatter.get(inv.matter_id) ?? 0) + Number(inv.amount_paid))
        if (inv.status === 'issued' || inv.status === 'partially_paid') {
          outByMatter.set(inv.matter_id, (outByMatter.get(inv.matter_id) ?? 0) + (Number(inv.total) - Number(inv.amount_paid)))
        }
      }

      const rows: MatterRow[] = matters.map((m) => ({
        id: m.id,
        reference_number: m.reference_number,
        title: m.title,
        clientCompanyName: m.clientCompanyName,
        unbilledTime: timeByMatter.get(m.id) ?? 0,
        unbilledExpenses: expByMatter.get(m.id) ?? 0,
        outstanding: outByMatter.get(m.id) ?? 0,
        collected: colByMatter.get(m.id) ?? 0,
        currency,
      }))

      rows.sort((a, b) => b.outstanding + b.unbilledTime + b.unbilledExpenses - (a.outstanding + a.unbilledTime + a.unbilledExpenses))
      return { rows, currencies: currencyOptions.length ? currencyOptions : [currency] }
    },
  })

  const reportRows = useMemo(() => reportQuery.data?.rows ?? [], [reportQuery.data?.rows])
  const reportCurrencies = useMemo(
    () => reportQuery.data?.currencies ?? [defaultCurrency],
    [reportQuery.data?.currencies, defaultCurrency],
  )

  const totals = useMemo(() => {
    const rows = reportRows
    const currency = normalizeCurrencyCode(currencyFilter)
    const unbilledTime = rows.reduce((s, r) => s + r.unbilledTime, 0)
    const unbilledExpenses = rows.reduce((s, r) => s + r.unbilledExpenses, 0)
    const outstanding = rows.reduce((s, r) => s + r.outstanding, 0)
    const collected = rows.reduce((s, r) => s + r.collected, 0)
    const wip = unbilledTime + unbilledExpenses
    const openExposure = wip + outstanding
    const mattersWithBalance = rows.filter((r) => r.unbilledTime + r.unbilledExpenses + r.outstanding + r.collected > 0).length
    const collectionDenominator = collected + outstanding
    const collectionRate = collectionDenominator > 0 ? (collected / collectionDenominator) * 100 : null
    return {
      currency,
      unbilledTime,
      unbilledExpenses,
      outstanding,
      collected,
      wip,
      openExposure,
      mattersWithBalance,
      collectionRate,
    }
  }, [reportRows, currencyFilter])

  const pieData = useMemo(() => {
    const items = [
      { name: 'Unbilled time', value: totals.unbilledTime, key: 'time' },
      { name: 'Unbilled expenses', value: totals.unbilledExpenses, key: 'expenses' },
      { name: 'Outstanding AR', value: totals.outstanding, key: 'ar' },
      { name: 'Collected', value: totals.collected, key: 'collected' },
    ]
    return items.filter((d) => d.value > 0)
  }, [totals])

  const topMattersChart = useMemo(() => {
    const rows = reportRows
    return rows
      .map((r) => ({
        matter: formatMatterLabel(r),
        wip: r.unbilledTime + r.unbilledExpenses,
        outstanding: r.outstanding,
        total: r.unbilledTime + r.unbilledExpenses + r.outstanding,
      }))
      .filter((r) => r.total > 0)
      .slice(0, 8)
  }, [reportRows])

  const tableRows = useMemo(() => {
    let rows = reportRows
    const q = search.trim().toLowerCase()
    if (q) {
      rows = rows.filter((r) => matterMatchesSearch(r, q))
    }
    if (openOnly) {
      rows = rows.filter((r) => r.unbilledTime + r.unbilledExpenses + r.outstanding > 0)
    }
    return rows
  }, [reportRows, search, openOnly])

  const exportCsv = () => {
    const rows = reportRows
    if (!rows.length) {
      setExportMsg('No rows to export.')
      return
    }
    const header = ['Reference', 'Title', 'UnbilledTime', 'UnbilledExpenses', 'Outstanding', 'Collected', 'Currency']
    const lines = rows.map((r) =>
      [r.reference_number, `"${r.title.replaceAll('"', '""')}"`, r.unbilledTime, r.unbilledExpenses, r.outstanding, r.collected, r.currency].join(','),
    )
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `counselone-matter-financials-${firmId.slice(0, 8)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    setExportMsg('CSV downloaded (filtered to matters you can access).')
  }

  if (!hasPermission('report.read')) {
    return <Alert variant="warning">You do not have permission to view reports.</Alert>
  }

  const hasFinancialData = pieData.length > 0

  return (
    <div className="workspace-full space-y-6">
      {exportMsg ? <Alert variant="success">{exportMsg}</Alert> : null}
      {reportQuery.error ? <Alert variant="error">{(reportQuery.error as Error).message}</Alert> : null}

      <CurrencyFilter
        value={currencyFilter}
        currencies={reportCurrencies}
        firmDefault={defaultCurrency}
        onChange={setCurrencyFilter}
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-stretch">
        <div className="reports-hero">
          <div className="pointer-events-none absolute -right-4 -top-6 opacity-[0.12]">
            <PieChartIcon className="h-40 w-40" strokeWidth={1} />
          </div>
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-gold/90">Firm financial snapshot</p>
              <p className="mt-1 font-display text-3xl font-semibold tracking-tight tabular-nums">
                {formatMoney(totals.openExposure, totals.currency)}
              </p>
              <p className="mt-1 text-sm text-white/70">
                Open exposure (WIP {formatMoney(totals.wip, totals.currency)} + AR {formatMoney(totals.outstanding, totals.currency)})
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm">
                <p className="text-[10px] uppercase tracking-wider text-white/60">Matters with activity</p>
                <p className="text-xl font-semibold tabular-nums">{totals.mattersWithBalance}</p>
              </div>
              {totals.collectionRate != null ? (
                <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm">
                  <p className="text-[10px] uppercase tracking-wider text-white/60">Collection rate</p>
                  <p className="text-xl font-semibold tabular-nums">{totals.collectionRate.toFixed(0)}%</p>
                </div>
              ) : null}
            </div>
          </div>
        </div>
        <ReportsGuideCallout />
      </div>

      <div className="metric-ribbon sm:grid-cols-2 xl:grid-cols-4">
        <ReportMetric
          icon={Clock}
          label="Unbilled time"
          value={formatMoney(totals.unbilledTime, totals.currency)}
          tone="navy"
        />
        <ReportMetric
          icon={Wallet}
          label="Unbilled expenses"
          value={formatMoney(totals.unbilledExpenses, totals.currency)}
          tone="teal"
        />
        <ReportMetric
          icon={Banknote}
          label="Outstanding AR"
          value={formatMoney(totals.outstanding, totals.currency)}
          tone="warning"
          highlight
        />
        <ReportMetric
          icon={FileText}
          label="Collected (listed)"
          value={formatMoney(totals.collected, totals.currency)}
          tone="success"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="report-chart-card">
          <div className="border-b border-border/60 px-5 py-4">
            <p className="font-display text-base font-semibold text-midnight-navy">Portfolio mix</p>
            <p className="mt-0.5 text-sm text-muted">Where firm value sits today — unbilled work vs receivables vs collected</p>
          </div>
          <ChartFrame className="h-[300px] w-full px-2 pb-2">
            {!hasFinancialData && !reportQuery.isLoading ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted">
                <p>No financial amounts yet.</p>
                <p className="text-xs">Record time, expenses, or issue invoices to populate this view.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="46%"
                    innerRadius={62}
                    outerRadius={92}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.key} fill={BUCKET_COLORS[entry.key] ?? CHART_COLORS.teal} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(value) => formatMoney(Number(value), totals.currency)}
                  />
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 4 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </ChartFrame>
        </div>

        <div className="report-chart-card">
          <div className="border-b border-border/60 px-5 py-4">
            <p className="font-display text-base font-semibold text-midnight-navy">Top open matters</p>
            <p className="mt-0.5 text-sm text-muted">WIP and outstanding AR by matter (top {topMattersChart.length || 0})</p>
          </div>
          <ChartFrame className="h-[300px] w-full px-2 pb-2">
            {!topMattersChart.length && !reportQuery.isLoading ? (
              <div className="flex h-full items-center justify-center text-sm text-muted">No open balances by matter.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topMattersChart} barGap={2} margin={{ top: 12, right: 8, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e0db" vertical={false} />
                  <XAxis
                    dataKey="matter"
                    tick={{ fill: '#6b7280', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                    angle={-24}
                    textAnchor="end"
                    height={52}
                  />
                  <YAxis
                    tick={{ fill: '#6b7280', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v))}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(value) => formatMoney(Number(value), totals.currency)}
                  />
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                  <Bar dataKey="wip" name="WIP" stackId="a" fill={CHART_COLORS.navy} radius={[0, 0, 0, 0]} maxBarSize={36} />
                  <Bar dataKey="outstanding" name="Outstanding" stackId="a" fill={CHART_COLORS.warning} radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartFrame>
        </div>
      </div>

      <section className="ledger-frame overflow-hidden">
        <div className="ledger-frame__bar">
          <span className="font-display text-base font-semibold">Matter financial summary</span>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="border-white/25 bg-white/10 text-[#f4f2ed] hover:bg-white/20"
            onClick={exportCsv}
            disabled={!reportRows.length}
          >
            <Download className="h-4 w-4" /> Export CSV
          </Button>
        </div>

        <div className="ledger-toolbar">
          <div className="relative min-w-[200px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input
              className="pl-9"
              placeholder="Search matter, title, or client…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                openOnly ? 'bg-midnight-navy text-[#f4f2ed]' : 'bg-surface text-muted ring-1 ring-border/80 hover:bg-warm-ivory',
              )}
              onClick={() => setOpenOnly((v) => !v)}
            >
              Open balances only
            </button>
            <Badge className="font-normal">{tableRows.length} row{tableRows.length === 1 ? '' : 's'}</Badge>
          </div>
        </div>

        {reportQuery.isLoading ? (
          <p className="p-8 text-sm text-muted">Loading matter financials…</p>
        ) : !tableRows.length ? (
          <p className="p-8 text-center text-sm text-muted">
            {search || openOnly ? 'No matters match your filters.' : 'No matters in scope.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Matter</th>
                  <th className="text-right">Unbilled time</th>
                  <th className="text-right">Unbilled expenses</th>
                  <th className="text-right">Outstanding</th>
                  <th className="text-right">Collected</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map((r) => {
                  const open = r.unbilledTime + r.unbilledExpenses + r.outstanding
                  return (
                    <tr key={r.id}>
                      <td>
                        <span className="font-medium text-slate-teal">{formatMatterBrief(r)}</span>
                        {open > 0 ? (
                          <span className="mt-1 inline-block text-[10px] font-medium uppercase tracking-wide text-muted">
                            Open {formatMoney(open, r.currency)}
                          </span>
                        ) : null}
                      </td>
                      <td className="text-right tabular-nums">{formatMoney(r.unbilledTime, r.currency)}</td>
                      <td className="text-right tabular-nums">{formatMoney(r.unbilledExpenses, r.currency)}</td>
                      <td className="text-right font-medium tabular-nums text-warning">{formatMoney(r.outstanding, r.currency)}</td>
                      <td className="text-right tabular-nums text-success">{formatMoney(r.collected, r.currency)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="text-xs text-muted">PDF export and profitability overhead policy are deferred. Totals respect matter-level RLS.</p>
    </div>
  )
}

function ReportsGuideCallout() {
  return (
    <div className="flex flex-col justify-center gap-2 rounded-[var(--radius-panel)] border border-dashed border-border/90 bg-surface/80 px-4 py-3 lg:max-w-xs">
      <p className="text-sm text-midnight-navy">
        Charts aggregate billable WIP, approved expenses, issued invoice balances, and payments recorded on invoices in scope.
      </p>
    </div>
  )
}

function ReportMetric({
  icon: Icon,
  label,
  value,
  tone,
  highlight,
}: {
  icon: typeof Clock
  label: string
  value: string
  tone: 'navy' | 'teal' | 'warning' | 'success'
  highlight?: boolean
}) {
  const iconBg =
    tone === 'navy'
      ? 'bg-midnight-navy/10 text-midnight-navy'
      : tone === 'teal'
        ? 'bg-slate-teal/12 text-slate-teal'
        : tone === 'warning'
          ? 'bg-warning/12 text-warning'
          : 'bg-success/12 text-success'

  return (
    <div
      className={cn(
        'metric-ribbon__cell flex-row items-center justify-between gap-4 sm:flex',
        highlight && 'metric-ribbon__cell--highlight',
      )}
    >
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</p>
        <p className="mt-1 text-2xl font-semibold tracking-tight text-midnight-navy tabular-nums">{value}</p>
      </div>
      <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl', iconBg)}>
        <Icon className="h-5 w-5" aria-hidden />
      </span>
    </div>
  )
}

function ChartFrame({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('min-h-[200px]', className)}>{children}</div>
}