import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { GovernancePanel } from '@/features/governance/governance-panel'

export function GovernancePage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null
  return (
    <>
      <PageHeader
        title="Firm Governance"
        description="System roles, member role assignment and restricted matter access."
      />
      <GovernancePanel firmId={firmId} />
    </>
  )
}