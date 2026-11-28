import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { SubscriptionPanel } from '@/features/subscription/subscription-panel'

export function SubscriptionPage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null
  return (
    <>
      <PageHeader
        title="Subscription & Plan"
        description="Your firm's CounselOne subscription plan, free trial, payments, and platform invoices from CounselOne."
      />
      <SubscriptionPanel firmId={firmId} />
    </>
  )
}