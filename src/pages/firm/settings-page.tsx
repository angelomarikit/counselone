import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { FirmSettingsPanel } from '@/features/settings/firm-settings-panel'

export function FirmSettingsPage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null
  return (
    <>
      <PageHeader title="Firm Settings" description="Workspace profile, regional defaults and branding." />
      <FirmSettingsPanel firmId={firmId} />
    </>
  )
}