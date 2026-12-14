import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ExpensesPanel } from '@/features/expenses/expenses-panel'
import { Alert } from '@/components/ui/alert'
import { useFirm } from '@/features/firms/firm-provider'
import { supabase } from '@/lib/supabase'
import { formatMoney } from '@/lib/money'

export function FinanceExpensesShell({ firmId }: { firmId: string }) {
  const { canAccessExpenseApproval, hasPermission } = useFirm()
  const unbilledQuery = useQuery({
    queryKey: ['firm-unbilled-billing-summary', firmId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_firm_unbilled_billing_summary', { p_firm_id: firmId })
      if (error) throw error
      return data as {
        unbilled_time_count: number
        unbilled_time_amount?: number
        unbilled_expense_count: number
        unbilled_expense_amount: number
      }
    },
  })

  const u = unbilledQuery.data

  const pendingApprovalQuery = useQuery({
    queryKey: ['expense-approval-count', firmId],
    enabled: canAccessExpenseApproval && hasPermission('expense.approve'),
    queryFn: async () => {
      const { count, error } = await supabase
        .from('expenses')
        .select('id', { count: 'exact', head: true })
        .eq('firm_id', firmId)
        .eq('status', 'submitted')
      if (error) throw error
      return count ?? 0
    },
  })

  const pendingApproval = pendingApprovalQuery.data ?? 0

  return (
    <>
      {canAccessExpenseApproval && hasPermission('expense.approve') && pendingApproval > 0 ? (
        <Alert variant="warning" className="mb-4">
          <strong>{pendingApproval}</strong> expense{pendingApproval === 1 ? '' : 's'} waiting for approval.{' '}
          <Link to={`/app/${firmId}/expenses/approval`} className="font-medium text-slate-teal underline">
            Open expense approval
          </Link>
        </Alert>
      ) : null}
      <Alert variant="info" className="mb-6">
        Approved billable expenses flow into draft invoices on{' '}
        <Link to={`/app/${firmId}/billing`} className="font-medium text-slate-teal underline">
          Billing
        </Link>
        .
        {u ? (
          <>
            {' '}
            Ready to bill: {u.unbilled_time_count} time ({formatMoney(Number(u.unbilled_time_amount ?? 0))}) ·{' '}
            {u.unbilled_expense_count} expense(s) ({formatMoney(Number(u.unbilled_expense_amount))}).
          </>
        ) : null}
      </Alert>
      <ExpensesPanel firmId={firmId} />
    </>
  )
}