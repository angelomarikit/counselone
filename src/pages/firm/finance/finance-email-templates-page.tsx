import { useParams } from 'react-router-dom'
import { EmailTemplatesPanel } from '@/features/email-templates/panels/email-templates-panel'

export function FinanceEmailTemplatesPage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null
  return <EmailTemplatesPanel scope="firm" firmId={firmId} />
}