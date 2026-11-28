import { PlatformFinancePageHeader } from '@/features/platform-finance/components/platform-finance-page-header'
import { PlatformFinanceNotice } from '@/features/platform-finance/components/platform-finance-notice'
import { FinanceBillingSettingsPanel } from '@/features/finance/panels/finance-billing-settings-panel'

export function PlatformFinanceBillingSettingsPage() {
  return (
    <div className="mx-auto w-full max-w-7xl">
      <PlatformFinancePageHeader
        title="Billing Settings"
        description="Platform invoice presentation, subscription tax defaults, and operator billing policies."
      />
      <PlatformFinanceNotice />
      <FinanceBillingSettingsPanel suppressBanner />
    </div>
  )
}