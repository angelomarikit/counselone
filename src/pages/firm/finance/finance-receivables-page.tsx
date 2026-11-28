import { PageHeader } from '@/components/layout/page-header'
import { FinanceReceivablesPanel } from '@/features/finance/panels/finance-receivables-panel'

export function FinanceReceivablesPage() {
  return (
    <>
      <PageHeader title="Accounts Receivable" description="Outstanding balances, aging, collections, and statements of account." />
      <FinanceReceivablesPanel />
    </>
  )
}