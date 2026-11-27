import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { ExpensesPanel } from '@/features/expenses/expenses-panel'

export function ExpensesPage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null
  return (
    <>
      <PageHeader title="Expenses & Receipts" description="Capture matter costs, approve billable items, and mark disbursements." />
      <ExpensesPanel firmId={firmId} />
    </>
  )
}