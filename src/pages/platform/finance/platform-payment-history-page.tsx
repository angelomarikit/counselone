import { PlatformFinancePageHeader } from '@/features/platform-finance/components/platform-finance-page-header'
import { PlatformPaymentHistoryPanel } from '@/features/manual-payments/panels/platform-payment-history-panel'

export function PlatformPaymentHistoryPage() {
  return (
    <div className="mx-auto w-full max-w-7xl">
      <PlatformFinancePageHeader
        title="Payment History"
        description="Verified and rejected subscription payment submissions for CounselOne platform billing."
      />
      <PlatformPaymentHistoryPanel />
    </div>
  )
}