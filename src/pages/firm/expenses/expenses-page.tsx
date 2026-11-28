import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { FinanceExpensesShell } from '@/features/finance/panels/finance-expenses-shell'

export function ExpensesPage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null
  return (
    <>
      <PageHeader
        title="Expenses & Disbursements"
        description="Capture client-related costs, receipts, reimbursable status, and tax treatment."
      />
      <FinanceExpensesShell firmId={firmId} />
    </>
  )
}