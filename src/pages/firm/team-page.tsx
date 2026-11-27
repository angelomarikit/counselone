import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { TeamPanel } from '@/features/team/team-panel'

export function TeamPage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null
  return (
    <>
      <PageHeader title="Team Management" description="View memberships and send invitation-based onboarding links." />
      <TeamPanel firmId={firmId} />
    </>
  )
}