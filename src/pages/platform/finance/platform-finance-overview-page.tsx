import { PlatformFinanceOverviewPanel } from '@/features/platform-finance/panels/platform-finance-overview-panel'
import { PlatformFinancePageHeader } from '@/features/platform-finance/components/platform-finance-page-header'

export function PlatformFinanceOverviewPage() {
  return (
    <div className="mx-auto w-full max-w-7xl">
      <PlatformFinancePageHeader
        title="Financial Overview"
        description="SaaS subscription revenue, collections, trials, and CounselOne operating metrics — not law firm client billings."
      />
      <PlatformFinanceOverviewPanel />
    </div>
  )
}