import { PlatformFinancePageHeader } from '@/features/platform-finance/components/platform-finance-page-header'
import { PlatformFinanceNotice } from '@/features/platform-finance/components/platform-finance-notice'
import { FinanceTaxCompliancePanel } from '@/features/finance/panels/finance-tax-compliance-panel'
import { COUNSELONE_OPERATOR_BIR_PROFILE } from '@/features/platform-finance/platform-finance-sample-data'

export function PlatformFinanceTaxPage() {
  return (
    <div className="mx-auto w-full max-w-7xl">
      <PlatformFinancePageHeader
        title="Tax Compliance (BIR)"
        description="CounselOne operator tax profile, VAT, withholding, and working papers based on subscription revenue only."
      />
      <PlatformFinanceNotice />
      <FinanceTaxCompliancePanel birProfile={COUNSELONE_OPERATOR_BIR_PROFILE} scopeLabel="CounselOne operator" suppressBanner />
    </div>
  )
}