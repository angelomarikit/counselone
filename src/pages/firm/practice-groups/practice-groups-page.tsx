import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { PracticeGroupsPanel } from '@/features/practice/practice-groups-panel'
import { PlanFeatureGate } from '@/features/subscription/plan-feature-gate'

export function PracticeGroupsPage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null
  return (
    <>
      <PageHeader
        title="Practice Groups"
        description="Offices, practice groups, team membership and matter assignments."
      />
      <PlanFeatureGate feature="practice_groups">
        <PracticeGroupsPanel firmId={firmId} />
      </PlanFeatureGate>
    </>
  )
}