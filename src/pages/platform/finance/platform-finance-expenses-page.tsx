import { PlatformFinancePageHeader } from '@/features/platform-finance/components/platform-finance-page-header'
import { PlatformFinanceNotice } from '@/features/platform-finance/components/platform-finance-notice'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'

const OPEX = [
  { id: '1', category: 'Cloud infrastructure', vendor: 'Hosting provider', date: '2026-11-01', amount: 185000 },
  { id: '2', category: 'Payment gateway fees', vendor: 'Xendit', date: '2026-11-15', amount: 12400 },
  { id: '3', category: 'Payroll — engineering', vendor: 'Internal', date: '2026-11-25', amount: 420000 },
]

export function PlatformFinanceExpensesPage() {
  return (
    <div className="mx-auto w-full max-w-7xl">
      <PlatformFinancePageHeader
        title="Expenses"
        description="CounselOne operating expenses supporting the platform. Excludes any law firm client disbursements."
      />
      <PlatformFinanceNotice />
      <FinanceDataTable
        rows={OPEX}
        columns={[
          { key: 'date', header: 'Date' },
          { key: 'category', header: 'Category' },
          { key: 'vendor', header: 'Vendor' },
          { key: 'amount', header: 'Amount', align: 'right' },
        ]}
      />
    </div>
  )
}