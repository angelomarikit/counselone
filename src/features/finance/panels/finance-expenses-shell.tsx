import { ExpensesPanel } from '@/features/expenses/expenses-panel'
import { FinanceSampleBanner } from '@/features/finance/components/finance-sample-banner'
import { Alert } from '@/components/ui/alert'

export function FinanceExpensesShell({ firmId }: { firmId: string }) {
  return (
    <>
      <FinanceSampleBanner />
      <Alert variant="info" className="mb-6">
        Reimbursable disbursements and input VAT eligibility follow supporting documents and firm accounting configuration —
        not all client charges are VAT-exempt by default.
      </Alert>
      <ExpensesPanel firmId={firmId} />
    </>
  )
}