import { PageHeader } from '@/components/layout/page-header'
import { FinancePaymentsPanel } from '@/features/finance/panels/finance-payments-panel'

export function FinancePaymentsPage() {
  return (
    <>
      <PageHeader title="Payments" description="Record collections, allocate across invoices, and reconcile withholding tax." />
      <FinancePaymentsPanel />
    </>
  )
}