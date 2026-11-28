import { PageHeader } from '@/components/layout/page-header'
import { FinanceOverviewPanel } from '@/features/finance/panels/finance-overview-panel'

export function FinanceOverviewPage() {
  return (
    <>
      <PageHeader
        title="Financial Overview"
        description="Revenue, collections, receivables, expenses, retainers, and estimated tax liabilities at a glance."
      />
      <FinanceOverviewPanel />
    </>
  )
}