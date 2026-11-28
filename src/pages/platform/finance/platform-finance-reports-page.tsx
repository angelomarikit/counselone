import { PlatformFinancePageHeader } from '@/features/platform-finance/components/platform-finance-page-header'
import { PlatformFinanceNotice } from '@/features/platform-finance/components/platform-finance-notice'
import { PlatformReportsPage } from '@/pages/platform/platform-reports-page'
import { FinanceReportsHubPanel } from '@/features/finance/panels/finance-reports-hub-panel'

export function PlatformFinanceReportsPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-10">
      <PlatformFinancePageHeader
        title="Financial Reports"
        description="Platform sales, collections, VAT, withholding, and audit working papers — never aggregate confidential firm client billings."
      />
      <PlatformFinanceNotice />
      <PlatformReportsPage embedded />
      <section>
        <h2 className="mb-4 font-display text-lg font-semibold text-midnight-navy">Additional operator reports</h2>
        <FinanceReportsHubPanel suppressBanner scope="platform" />
      </section>
    </div>
  )
}