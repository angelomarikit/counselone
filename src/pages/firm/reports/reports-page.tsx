import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { ReportsPanel } from '@/features/reports/reports-panel'

export function ReportsPage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null
  return (
    <>
      <PageHeader title="Reports" description="Matter-level unbilled work, receivables and collections." />
      <ReportsPanel firmId={firmId} />
    </>
  )
}