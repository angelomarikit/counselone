import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { BillingPanel } from '@/features/billing/billing-panel'

export function BillingPage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null
  return (
    <>
      <PageHeader title="Billing & Collections" description="Draft invoices from time, issue, and record payments." />
      <BillingPanel firmId={firmId} />
    </>
  )
}