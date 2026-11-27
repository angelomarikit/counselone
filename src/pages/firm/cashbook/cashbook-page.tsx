import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { CashbookPanel } from '@/features/cashbook/cashbook-panel'

export function CashbookPage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null
  return (
    <>
      <PageHeader
        title="Cashbook"
        description="Track operating cash in and out. Payments and paid expenses post automatically; use manual entries for everything else."
      />
      <CashbookPanel firmId={firmId} />
    </>
  )
}