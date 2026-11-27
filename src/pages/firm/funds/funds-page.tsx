import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { ClientFundsPanel } from '@/features/funds/client-funds-panel'

export function FundsPage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null
  return (
    <>
      <PageHeader
        title="Client Funds & Trust"
        description="Per-matter trust balances, deposits, disbursements, and invoice applications separate from operating cash."
      />
      <ClientFundsPanel firmId={firmId} />
    </>
  )
}