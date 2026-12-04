import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { GovernancePanel } from '@/features/governance/governance-panel'
import { PlanFeatureGate } from '@/features/subscription/plan-feature-gate'

export function GovernancePage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null
  return (
    <>
      <PageHeader
        title="Firm Governance"
        description="System roles, member role assignment and restricted matter access."
      />
      <PlanFeatureGate feature="firm_governance">
        <GovernancePanel firmId={firmId} />
      </PlanFeatureGate>
    </>
  )
}