import { PageHeader } from '@/components/layout/page-header'
import { FinanceTaxCompliancePanel } from '@/features/finance/panels/finance-tax-compliance-panel'

export function FinanceTaxPage() {
  return (
    <>
      <PageHeader title="Tax Compliance (BIR)" description="Philippine tax overview, registration, VAT, withholding, and compliance calendar." />
      <FinanceTaxCompliancePanel />
    </>
  )
}