import { useQuery } from '@tanstack/react-query'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert } from '@/components/ui/alert'
import { AppLoader } from '@/components/layout/app-loader'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import { FinanceKpiGrid } from '@/features/finance/components/finance-kpi-grid'
import { PlatformFinanceNotice } from '@/features/platform-finance/components/platform-finance-notice'
import { parsePlatformDashboardMetrics, formatMonthLabel, formatPhp } from '@/features/platform/platform-billing-types'
import { supabase } from '@/lib/supabase'
import { FinanceExportToolbar } from '@/features/finance/components/finance-export-toolbar'
import type { FinanceExportSection } from '@/lib/finance-report-export'
import { formatUserError } from '@/lib/user-messages'

export function PlatformFinanceOverviewPanel() {
  const metricsQuery = useQuery({
    queryKey: ['platform-finance-overview-metrics'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('platform_dashboard_metrics')
      if (error) throw error
      return parsePlatformDashboardMetrics(data)
    },
  })

  if (metricsQuery.isLoading) {
    return <AppLoader variant="content" label="Loading platform financial metrics…" />
  }

  if (metricsQuery.error) {
    return <Alert variant="error">{formatUserError(metricsQuery.error, 'Could not load platform metrics.')}</Alert>
  }

  const m = metricsQuery.data!
  const maxSales = Math.max(1, ...m.sales_by_month.map((r) => Number(r.amount)))

  const countCards = [
    { label: 'Active paid subscriptions', value: m.active_paid_subscriptions ?? 0 },
    { label: 'Active free trials', value: m.active_trials ?? 0 },
    { label: 'Expiring trials (7 days)', value: m.expiring_trials ?? 0 },
    { label: 'Billable subscriptions', value: m.total_subscriptions },
  ]

  const kpis = [
    { id: 'mrr', label: 'Monthly recurring revenue (MRR)', value: m.mrr_php ?? 0 },
    { id: 'arr', label: 'Annual recurring revenue (ARR)', value: m.arr_php ?? 0 },
    { id: 'revenue', label: 'Total platform revenue (collected)', value: m.total_sales_php },
    { id: 'collected', label: 'Total collected payments', value: m.total_sales_php },
    { id: 'outstanding', label: 'Outstanding subscription payments', value: m.outstanding_php ?? 0 },
    { id: 'overdue', label: 'Overdue subscription payments', value: m.overdue_php ?? 0 },
    { id: 'opex', label: 'Platform operating expenses', value: 0 },
    { id: 'tax', label: 'Estimated tax liabilities', value: 0 },
  ]

  const exportSections: FinanceExportSection[] = [
    {
      title: 'Subscription metrics (PHP)',
      headers: ['Metric', 'Value'],
      rows: kpis.map((k) => [k.label, formatPhp(k.value)]),
    },
    {
      title: 'Subscription counts',
      headers: ['Metric', 'Count'],
      rows: countCards.map((c) => [c.label, c.value]),
    },
    {
      title: 'Collections by month',
      headers: ['Month', 'Collected (PHP)'],
      rows: m.sales_by_month.map((r) => [formatMonthLabel(r.month), formatPhp(Number(r.amount))]),
    },
    {
      title: 'Near due subscription invoices',
      headers: ['Firm', 'Invoice', 'Due date', 'Amount (PHP)'],
      rows: m.near_due_invoices.map((inv) => [
        inv.firm_name,
        inv.invoice_number,
        inv.due_date,
        formatPhp(Number(inv.amount_php)),
      ]),
    },
  ]

  return (
    <>
      <FinanceExportToolbar
        reportTitle="Platform Financial Overview"
        subtitle="CounselOne subscription revenue and collections only"
        fileBaseName="counselone-platform-financial-overview"
        sections={exportSections}
      />
      <PlatformFinanceNotice />
      <Alert variant="success" className="mb-6">
        Live platform metrics from subscription profiles and platform subscription invoices only.
      </Alert>

      <FinanceKpiGrid items={kpis} />

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {countCards.map((item) => (
          <div key={item.label} className="rounded-xl border border-border bg-surface p-4 shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">{item.label}</p>
            <p className="mt-2 font-display text-3xl font-semibold tabular-nums text-midnight-navy">{item.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Subscription collections by month</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {m.sales_by_month.map((row) => (
              <div key={row.month} className="flex items-center gap-2">
                <span className="w-14 text-muted">{formatMonthLabel(row.month)}</span>
                <div
                  className="h-2 rounded bg-midnight-navy"
                  style={{ width: `${(Number(row.amount) / maxSales) * 100}%` }}
                />
                <span className="tabular-nums">{formatPhp(Number(row.amount))}</span>
              </div>
            ))}
            {!m.sales_by_month.length ? <p className="text-sm text-muted">No paid subscription invoices yet.</p> : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Upcoming renewals / near due</CardTitle>
          </CardHeader>
          <CardContent>
            <FinanceDataTable
              rows={m.near_due_invoices.map((inv) => ({
                id: inv.id,
                firm: inv.firm_name,
                invoice: inv.invoice_number,
                due: inv.due_date,
                amount: Number(inv.amount_php),
              }))}
              columns={[
                { key: 'firm', header: 'Firm' },
                { key: 'invoice', header: 'Invoice' },
                { key: 'due', header: 'Due' },
                { key: 'amount', header: 'Amount', align: 'right' },
              ]}
              emptyLabel="No invoices due in the next 14 days."
            />
          </CardContent>
        </Card>
      </div>
    </>
  )
}