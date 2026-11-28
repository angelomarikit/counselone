import { useParams } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert } from '@/components/ui/alert'
import { AppLoader } from '@/components/layout/app-loader'
import { FinanceFiltersBar } from '@/features/finance/components/finance-filters-bar'
import { FinanceKpiGrid } from '@/features/finance/components/finance-kpi-grid'
import { FinanceSampleBanner } from '@/features/finance/components/finance-sample-banner'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import { useFirmBillingOverview } from '@/features/finance/use-firm-billing-overview'
import { useFirm } from '@/features/firms/firm-provider'
import { FinanceExportToolbar } from '@/features/finance/components/finance-export-toolbar'
import type { FinanceExportSection } from '@/lib/finance-report-export'
import { formatMoney } from '@/lib/money'
import { formatUserError } from '@/lib/user-messages'

export function FinanceOverviewPanel() {
  const { firmId } = useParams<{ firmId: string }>()
  const { firm } = useFirm()
  const overviewQuery = useFirmBillingOverview(firmId, firm?.default_currency)

  if (!firmId) return null

  if (overviewQuery.isLoading) {
    return <AppLoader variant="content" label="Loading firm billing overview…" />
  }

  if (overviewQuery.error) {
    return <Alert variant="error">{formatUserError(overviewQuery.error, 'Could not load billing overview.')}</Alert>
  }

  const data = overviewQuery.data!
  const currency = data.currency
  const k = data.kpis
  const kpis = [
    { id: 'invoiced', label: 'Total invoiced revenue', value: k.total_invoiced },
    { id: 'collections', label: 'Total collections', value: k.total_collections },
    { id: 'outstanding', label: 'Outstanding receivables', value: k.outstanding },
    { id: 'overdue', label: 'Overdue receivables', value: k.overdue },
    { id: 'unbilled', label: 'Unbilled professional fees', value: k.unbilled_fees },
    { id: 'expenses', label: 'Total expenses', value: k.total_expenses },
    { id: 'retainers', label: 'Available retainer balances', value: k.retainer_balances ?? 0 },
    { id: 'tax', label: 'Estimated tax liabilities', value: k.estimated_tax ?? 0 },
  ]

  const chartRows = data.revenue_vs_collections
  const maxRevenue = Math.max(1, ...chartRows.map((m) => Math.max(m.revenue, m.collections)))

  const exportSections: FinanceExportSection[] = [
    {
      title: 'Key metrics',
      headers: ['Metric', 'Amount'],
      rows: kpis.map((kpi) => [kpi.label, formatMoney(kpi.value, currency)]),
    },
    {
      title: 'Revenue vs collections',
      headers: ['Month', 'Revenue', 'Collections'],
      rows: chartRows.map((r) => [r.month, formatMoney(r.revenue, currency), formatMoney(r.collections, currency)]),
    },
    {
      title: 'Accounts receivable aging',
      headers: ['Bucket', 'Balance'],
      rows: data.ar_aging.map((a) => [a.bucket, formatMoney(a.amount, currency)]),
    },
    {
      title: 'Recent transactions',
      headers: ['Date', 'Type', 'Reference', 'Client', 'Amount'],
      rows: data.recent_transactions.map((t) => [
        t.date,
        t.type,
        t.ref,
        t.client,
        formatMoney(t.amount, currency),
      ]),
    },
  ]

  return (
    <>
      <FinanceExportToolbar
        reportTitle="Financial Overview"
        subtitle={`${firm?.name ?? 'Firm'} · client billing summary`}
        fileBaseName={`counselone-firm-financial-overview-${firmId.slice(0, 8)}`}
        sections={exportSections}
      />
      {data.has_activity ? (
        <Alert variant="success" className="mb-6">
          Live firm billing data from your workspace invoices, payments, time, and expenses.
        </Alert>
      ) : (
        <FinanceSampleBanner />
      )}
      <FinanceFiltersBar />
      <FinanceKpiGrid items={kpis} currency={currency} />

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Monthly revenue vs collections</CardTitle>
          </CardHeader>
          <CardContent>
            {chartRows.length ? (
              <div className="space-y-4">
                {chartRows.map((row) => (
                  <div key={row.month} className="grid grid-cols-[48px_1fr] items-center gap-3 text-xs">
                    <span className="font-medium text-muted">{row.month}</span>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <div
                          className="h-2 rounded bg-midnight-navy"
                          style={{ width: `${(row.revenue / maxRevenue) * 100}%` }}
                        />
                        <span className="tabular-nums text-muted">Rev {formatMoney(row.revenue, currency)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div
                          className="h-2 rounded bg-slate-teal"
                          style={{ width: `${(row.collections / maxRevenue) * 100}%` }}
                        />
                        <span className="tabular-nums text-muted">Col {formatMoney(row.collections, currency)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">No invoice or payment history in this period yet.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Accounts receivable aging</CardTitle>
          </CardHeader>
          <CardContent>
            {data.ar_aging.length ? (
              <FinanceDataTable
                rows={data.ar_aging.map((a, i) => ({ id: String(i), ...a }))}
                currency={currency}
                columns={[
                  { key: 'bucket', header: 'Aging bucket' },
                  { key: 'amount', header: 'Balance', align: 'right' },
                ]}
              />
            ) : (
              <p className="text-sm text-muted">No outstanding receivables.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-8">
        <h2 className="mb-4 font-display text-lg font-semibold text-midnight-navy">Recent financial transactions</h2>
        {data.recent_transactions.length ? (
          <FinanceDataTable
            rows={data.recent_transactions.map((t) => ({ ...t }))}
            currency={currency}
            columns={[
              { key: 'date', header: 'Date' },
              { key: 'type', header: 'Type' },
              { key: 'ref', header: 'Reference' },
              { key: 'client', header: 'Client' },
              {
                key: 'amount',
                header: 'Amount',
                align: 'right',
                render: (r) => formatMoney(r.amount, currency),
              },
            ]}
          />
        ) : (
          <p className="text-sm text-muted">Issue an invoice or record a payment to see activity here.</p>
        )}
      </div>
    </>
  )
}