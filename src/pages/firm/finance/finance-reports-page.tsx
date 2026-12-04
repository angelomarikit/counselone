import { PageHeader } from '@/components/layout/page-header'
import { FinanceReportsHubPanel } from '@/features/finance/panels/finance-reports-hub-panel'
import { PlanFeatureGate } from '@/features/subscription/plan-feature-gate'

export function FinanceReportsPage() {
  return (
    <>
      <PageHeader title="Financial Reports" description="Sales, collections, aging, trust, VAT, and audit trail working papers." />
      <PlanFeatureGate feature="advanced_financial_reports">
        <FinanceReportsHubPanel />
      </PlanFeatureGate>
    </>
  )
}