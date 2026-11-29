import { PlatformFinancePageHeader } from '@/features/platform-finance/components/platform-finance-page-header'
import { PlatformFinanceNotice } from '@/features/platform-finance/components/platform-finance-notice'
import { PlatformFinanceComingSoon } from '@/features/platform-finance/components/platform-finance-coming-soon'

export function PlatformFinanceExpensesPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <PlatformFinancePageHeader
        title="Expenses"
        description="CounselOne operating expenses. Subscription collections and metrics are live under Financial Overview and Reports."
      />
      <PlatformFinanceNotice />
      <PlatformFinanceComingSoon
        title="Operator expense ledger"
        description="Track cloud, payroll, and gateway fees in your external books for now. A dedicated platform expense module is not required for SaaS launch."
      />
    </div>
  )
}