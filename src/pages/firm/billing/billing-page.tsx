import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { FinanceBillingWorkspace } from '@/features/finance/panels/finance-billing-workspace'

export function BillingPage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null
  return (
    <>
      <PageHeader title="Billing" description="Create billings from time and expenses, manage drafts, and route for approval." />
      <FinanceBillingWorkspace firmId={firmId} />
    </>
  )
}