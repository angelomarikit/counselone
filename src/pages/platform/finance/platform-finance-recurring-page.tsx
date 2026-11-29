import { PlatformFinancePageHeader } from '@/features/platform-finance/components/platform-finance-page-header'
import { PlatformFinanceNotice } from '@/features/platform-finance/components/platform-finance-notice'
import { PlatformFinanceComingSoon } from '@/features/platform-finance/components/platform-finance-coming-soon'

export function PlatformFinanceRecurringPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <PlatformFinancePageHeader
        title="Recurring Billing"
        description="Manual subscription payments and renewals are handled via firm checkout and admin verification."
      />
      <PlatformFinanceNotice />
      <PlatformFinanceComingSoon
        title="Automated renewal schedules"
        description="Renewals extend when payments are approved. Card or gateway automation is out of scope until you enable a payment provider."
      />
    </div>
  )
}