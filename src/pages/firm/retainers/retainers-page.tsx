import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { RetainersPanel } from '@/features/retainers/retainers-panel'

export function RetainersPage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null
  return (
    <>
      <PageHeader title="Retainers" description="Included hours, rollover and utilization against recorded time." />
      <RetainersPanel firmId={firmId} />
    </>
  )
}