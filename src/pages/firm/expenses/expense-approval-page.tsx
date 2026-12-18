import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { ExpenseApprovalPanel } from '@/features/expenses/expense-approval-panel'
import { useFirm } from '@/features/firms/firm-provider'
import { Alert } from '@/components/ui/alert'

export function ExpenseApprovalPage() {
  const { firmId } = useParams<{ firmId: string }>()
  const { hasPermission, isLoading } = useFirm()

  if (!firmId) return null

  if (!isLoading && !hasPermission('expense.read')) {
    return (
      <>
        <PageHeader title="Expense approval" description="Review submitted firm expenses before they can be billed." />
        <Alert variant="warning">
          You do not have permission to view expenses. Ask your firm administrator to grant{' '}
          <strong>expense.read</strong>.
        </Alert>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Expense approval"
        description={
          hasPermission('expense.approve')
            ? 'Review pending expenses — approve or reject before pay and billing.'
            : 'View the firm expense approval queue. Only users with approve permission can record decisions.'
        }
      />
      <ExpenseApprovalPanel firmId={firmId} />
    </>
  )
}