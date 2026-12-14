import { Link, useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { ExpenseApprovalPanel } from '@/features/expenses/expense-approval-panel'
import { useFirm } from '@/features/firms/firm-provider'
import { Alert } from '@/components/ui/alert'

export function ExpenseApprovalPage() {
  const { firmId } = useParams<{ firmId: string }>()
  const { canAccessExpenseApproval, hasPermission, isLoading } = useFirm()

  if (!firmId) return null

  if (!isLoading && !canAccessExpenseApproval) {
    return (
      <>
        <PageHeader title="Expense approval" description="Review submitted firm expenses before they can be billed." />
        <Alert variant="warning">
          This page is only available to <strong>Managing Partner</strong> and <strong>Firm Administrator</strong>{' '}
          roles. Open the{' '}
          <Link to={`/app/${firmId}/expenses`} className="font-medium text-slate-teal underline">
            expense register
          </Link>{' '}
          if you need to record costs.
        </Alert>
      </>
    )
  }

  if (!isLoading && !hasPermission('expense.approve')) {
    return (
      <>
        <PageHeader title="Expense approval" />
        <Alert variant="warning">You do not have permission to approve expenses.</Alert>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Expense approval"
        description="Managing Partner and Firm Administrator review queue — approve or reject submitted expenses before pay & invoice."
      />
      <ExpenseApprovalPanel firmId={firmId} />
    </>
  )
}