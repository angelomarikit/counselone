import { PlatformFinancePageHeader } from '@/features/platform-finance/components/platform-finance-page-header'
import { PlatformPaymentVerificationPanel } from '@/features/manual-payments/panels/platform-payment-verification-panel'

export function PlatformPaymentVerificationPage() {
  return (
    <div className="mx-auto w-full max-w-7xl">
      <PlatformFinancePageHeader
        title="Payment Verification"
        description="Review submitted proofs, approve or reject payments, and preview how firm subscriptions would update."
      />
      <PlatformPaymentVerificationPanel />
    </div>
  )
}