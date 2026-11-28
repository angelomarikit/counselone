import { PageHeader } from '@/components/layout/page-header'
import { FinanceBillingSettingsPanel } from '@/features/finance/panels/finance-billing-settings-panel'

export function FinanceBillingSettingsPage() {
  return (
    <>
      <PageHeader title="Billing Settings" description="Default billing methods, terms, and invoice presentation for the firm." />
      <FinanceBillingSettingsPanel />
    </>
  )
}