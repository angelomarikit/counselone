import { PlatformFinancePageHeader } from '@/features/platform-finance/components/platform-finance-page-header'
import { PlatformFinanceNotice } from '@/features/platform-finance/components/platform-finance-notice'
import { FinanceReceivablesPanel } from '@/features/finance/panels/finance-receivables-panel'

export function PlatformFinanceReceivablesPage() {
  return (
    <div className="mx-auto w-full max-w-7xl">
      <PlatformFinancePageHeader
        title="Accounts Receivable"
        description="Outstanding subscription invoices and overdue firm accounts for the SaaS operator — not client receivables inside law firms."
      />
      <PlatformFinanceNotice />
      <FinanceReceivablesPanel scope="platform" suppressBanner />
    </div>
  )
}