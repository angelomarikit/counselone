import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import { FinanceFiltersBar } from '@/features/finance/components/finance-filters-bar'
import { FinanceKpiGrid } from '@/features/finance/components/finance-kpi-grid'
import { FinanceSampleBanner } from '@/features/finance/components/finance-sample-banner'
import { AR_AGING } from '@/features/finance/finance-sample-data'
import { Button } from '@/components/ui/button'

const CLIENT_BALANCES = [
  { id: 'c1', client: 'Cebu Logistics Corp.', matter: 'All matters', balance: 92000, oldest: '15 Dec 2026' },
  { id: 'c2', client: 'Meridian Holdings', matter: 'M-2026-0031', balance: 65000, oldest: '1 Dec 2026' },
  { id: 'c3', client: 'Tan & Associates', matter: 'M-2026-0018', balance: 38000, oldest: '10 Nov 2026' },
]

export function FinanceReceivablesPanel() {
  return (
    <>
      <FinanceSampleBanner />
      <FinanceFiltersBar />
      <FinanceKpiGrid
        items={[
          { id: 'out', label: 'Outstanding invoices', value: 535500, trend: 'Sample' },
          { id: 'od', label: 'Overdue accounts', value: 198400, trend: 'Sample' },
          { id: 'cur', label: 'Current (not yet due)', value: 337100, trend: '—' },
        ]}
      />

      <div className="mt-8 flex flex-wrap gap-2">
        <Button type="button" variant="ghost" disabled>
          Send payment reminder
        </Button>
        <Button type="button" variant="ghost">
          Statement of account
        </Button>
      </div>

      <h2 className="mb-4 mt-8 font-display text-lg font-semibold text-midnight-navy">Aging summary</h2>
      <FinanceDataTable
        rows={AR_AGING.map((a, i) => ({ id: String(i), ...a }))}
        columns={[
          { key: 'bucket', header: 'Bucket' },
          { key: 'amount', header: 'Balance', align: 'right' },
        ]}
      />

      <h2 className="mb-4 mt-8 font-display text-lg font-semibold text-midnight-navy">Client & matter balances</h2>
      <FinanceDataTable
        rows={CLIENT_BALANCES}
        columns={[
          { key: 'client', header: 'Client' },
          { key: 'matter', header: 'Matter' },
          { key: 'balance', header: 'Balance', align: 'right' },
          { key: 'oldest', header: 'Oldest due' },
        ]}
      />
    </>
  )
}