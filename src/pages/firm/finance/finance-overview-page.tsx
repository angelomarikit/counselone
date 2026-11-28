import { PageHeader } from '@/components/layout/page-header'
import { FinanceOverviewPanel } from '@/features/finance/panels/finance-overview-panel'

export function FinanceOverviewPage() {
  return (
    <>
      <PageHeader
        title="Financial Overview"
        description="Your law firm's revenue, collections, receivables, retainers, and expenses — separate from CounselOne subscription billing."
      />
      <FinanceOverviewPanel />
    </>
  )
}