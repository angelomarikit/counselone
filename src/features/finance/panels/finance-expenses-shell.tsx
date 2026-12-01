import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ExpensesPanel } from '@/features/expenses/expenses-panel'
import { Alert } from '@/components/ui/alert'
import { supabase } from '@/lib/supabase'
import { formatMoney } from '@/lib/money'

export function FinanceExpensesShell({ firmId }: { firmId: string }) {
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

  return (
    <>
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