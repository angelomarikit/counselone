import { useParams } from 'react-router-dom'
import { SubscriptionPanel } from '@/features/subscription/subscription-panel'

export function SubscriptionPage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null
  return <SubscriptionPanel firmId={firmId} />
}