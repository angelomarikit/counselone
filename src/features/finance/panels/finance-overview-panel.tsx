import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { FinanceFiltersBar } from '@/features/finance/components/finance-filters-bar'
import { FinanceKpiGrid } from '@/features/finance/components/finance-kpi-grid'
import { FinanceSampleBanner } from '@/features/finance/components/finance-sample-banner'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import {
  AR_AGING,
  FINANCE_KPIS,
  RECENT_TRANSACTIONS,
  REVENUE_VS_COLLECTIONS,
} from '@/features/finance/finance-sample-data'
import { formatMoney } from '@/lib/money'

const maxRevenue = Math.max(...REVENUE_VS_COLLECTIONS.map((m) => m.revenue))

export function FinanceOverviewPanel() {
  return (
  <>
      <FinanceSampleBanner />
      <FinanceFiltersBar />
      <FinanceKpiGrid items={FINANCE_KPIS} />

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Monthly revenue vs collections</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {REVENUE_VS_COLLECTIONS.map((row) => (
                <div key={row.month} className="grid grid-cols-[48px_1fr] items-center gap-3 text-xs">
                  <span className="font-medium text-muted">{row.month}</span>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <div
                        className="h-2 rounded bg-midnight-navy"
                        style={{ width: `${(row.revenue / maxRevenue) * 100}%` }}
                      />
                      <span className="tabular-nums text-muted">Rev {formatMoney(row.revenue)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div
                        className="h-2 rounded bg-slate-teal"
                        style={{ width: `${(row.collections / maxRevenue) * 100}%` }}
                      />
                      <span className="tabular-nums text-muted">Col {formatMoney(row.collections)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Accounts receivable aging</CardTitle>
          </CardHeader>
          <CardContent>
            <FinanceDataTable
              rows={AR_AGING.map((a, i) => ({ id: String(i), ...a }))}
              columns={[
                { key: 'bucket', header: 'Aging bucket' },
                { key: 'amount', header: 'Balance', align: 'right' },
              ]}
            />
          </CardContent>
        </Card>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        {(
          [
            { title: 'Revenue by client', rows: [{ name: 'Meridian Holdings', amt: 985000 }, { name: 'Cebu Logistics', amt: 642000 }, { name: 'Northgate REIT', amt: 512000 }] },
            { title: 'Revenue by matter', rows: [{ name: 'M-2026-0031', amt: 412000 }, { name: 'M-2026-0042', amt: 298000 }, { name: 'M-2026-0055', amt: 224500 }] },
            { title: 'Billing by lawyer', rows: [{ name: 'Atty. Reyes', amt: 890000 }, { name: 'Atty. Santos', amt: 712000 }, { name: 'Atty. Lim', amt: 445000 }] },
          ] as const
        ).map((block) => (
          <Card key={block.title}>
            <CardHeader>
              <CardTitle className="text-base">{block.title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {block.rows.map((row) => (
                <div key={row.name} className="flex justify-between gap-2">
                  <span className="text-muted">{row.name}</span>
                  <span className="tabular-nums font-medium">{formatMoney(row.amt)}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mt-8">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Expense breakdown (sample)</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
            {[
              { label: 'Court filing fees', amt: 42000 },
              { label: 'Transportation', amt: 28500 },
              { label: 'Government fees', amt: 61200 },
              { label: 'Documentation', amt: 31800 },
              { label: 'Office & other', amt: 222700 },
            ].map((row) => (
              <div key={row.label} className="flex justify-between rounded-lg border border-border/60 px-3 py-2">
                <span>{row.label}</span>
                <span className="tabular-nums">{formatMoney(row.amt)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="mt-8">
        <h2 className="mb-4 font-display text-lg font-semibold text-midnight-navy">Recent financial transactions</h2>
        <FinanceDataTable
          rows={RECENT_TRANSACTIONS.map((t) => ({ ...t }))}
          columns={[
            { key: 'date', header: 'Date' },
            { key: 'type', header: 'Type' },
            { key: 'ref', header: 'Reference' },
            { key: 'client', header: 'Client' },
            {
              key: 'amount',
              header: 'Amount',
              align: 'right',
              render: (r) => formatMoney(r.amount),
            },
          ]}
        />
      </div>
    </>
  )
}