import { PlatformFinancePageHeader } from '@/features/platform-finance/components/platform-finance-page-header'
import { PlatformFinanceNotice } from '@/features/platform-finance/components/platform-finance-notice'
import { PlatformInvoicesPage } from '@/pages/platform/platform-invoices-page'

export function PlatformFinanceInvoicesPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-4">
      <PlatformFinancePageHeader
        title="Invoices"
        description="Subscription invoices addressed to registered law firms."
      />
      <PlatformFinanceNotice />
      <PlatformInvoicesPage embedded />
    </div>
  )
}