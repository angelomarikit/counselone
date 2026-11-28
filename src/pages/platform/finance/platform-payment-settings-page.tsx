import { PlatformFinancePageHeader } from '@/features/platform-finance/components/platform-finance-page-header'
import { PlatformPaymentSettingsPanel } from '@/features/manual-payments/panels/platform-payment-settings-panel'

export function PlatformPaymentSettingsPage() {
  return (
    <div className="mx-auto w-full max-w-7xl">
      <PlatformFinancePageHeader
        title="Payment Settings"
        description="Configure GCash, Maya, QR Ph, bank transfer, and custom methods with QR codes and instructions for firm checkout."
      />
      <PlatformPaymentSettingsPanel />
    </div>
  )
}