import { PageHeader } from '@/components/layout/page-header'
import { FinanceInvoicesPanel } from '@/features/finance/panels/finance-invoices-panel'

export function FinanceInvoicesPage() {
  return (
    <>
      <PageHeader title="Invoices" description="Issue, track, and deliver professional invoices with Philippine tax detail fields." />
      <FinanceInvoicesPanel />
    </>
  )
}