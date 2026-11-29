import { PlatformFinancePageHeader } from '@/features/platform-finance/components/platform-finance-page-header'
import { PlatformFinanceNotice } from '@/features/platform-finance/components/platform-finance-notice'
import { PlatformFinanceComingSoon } from '@/features/platform-finance/components/platform-finance-coming-soon'

export function PlatformFinanceTaxPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <PlatformFinancePageHeader
        title="Tax Compliance (BIR)"
        description="CounselOne operator VAT and withholding working papers based on subscription revenue."
      />
      <PlatformFinanceNotice />
      <PlatformFinanceComingSoon
        title="Operator BIR profile"
        description="Enter CounselOne’s registered operator tax profile when counsel approves production invoice rules. Subscription metrics for filing exports are available under Financial Reports."
      />
    </div>
  )
}