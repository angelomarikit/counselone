import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { TimeEntriesPanel } from '@/features/billing/time-entries-panel'

export function TimePage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null
  return (
    <>
      <PageHeader
        title="Time Entries"
        description="Billable and non-billable time with rate snapshots for invoicing."
      />
      <TimeEntriesPanel firmId={firmId} />
    </>
  )
}