import { PlatformFinancePageHeader } from '@/features/platform-finance/components/platform-finance-page-header'
import { PlatformFinanceNotice } from '@/features/platform-finance/components/platform-finance-notice'
import { PlatformReportsPage } from '@/pages/platform/platform-reports-page'
export function PlatformFinanceReportsPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-10">
      <PlatformFinancePageHeader
        title="Financial Reports"
        description="Live subscription collections and invoice status from production data — not law firm client billing."
      />
      <PlatformFinanceNotice />
      <PlatformReportsPage embedded />
    </div>
  )
}