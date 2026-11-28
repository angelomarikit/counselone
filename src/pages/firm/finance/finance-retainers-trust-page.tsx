import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { FinanceRetainersTrustPanel } from '@/features/finance/panels/finance-retainers-trust-panel'

export function FinanceRetainersTrustPage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null
  return (
    <>
      <PageHeader
        title="Retainers & Trust Funds"
        description="Retainer agreements, advances, trust deposits, and client fund ledgers separate from operating revenue."
      />
      <FinanceRetainersTrustPanel firmId={firmId} />
    </>
  )
}