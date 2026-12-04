import { Link, useParams } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import type { PlanFeatureId } from '@/lib/plan-entitlements'
import { planFeatureLockMessage } from '@/lib/plan-entitlements'
import { useFirmPlanEntitlements } from '@/features/subscription/use-firm-plan-entitlements'

export function PlanFeatureGate({
  feature,
  children,
}: {
  feature: PlanFeatureId
  children: React.ReactNode
}) {
  const { firmId } = useParams<{ firmId: string }>()
  const { context, query, canAccessFeature } = useFirmPlanEntitlements(firmId)

  if (query.isLoading) {
    return <p className="text-sm text-muted">Checking subscription…</p>
  }

  if (!context || canAccessFeature(feature)) {
    return <>{children}</>
  }

  const msg = planFeatureLockMessage(feature, context)

  return (
    <div className="mx-auto max-w-lg space-y-4 rounded-lg border border-border bg-surface p-6">
      <div className="flex gap-3">
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-muted-gold" aria-hidden />
        <div>
          <h2 className="text-lg font-semibold text-midnight-navy">{msg.title}</h2>
          <p className="mt-2 text-sm text-muted">{msg.description}</p>
        </div>
      </div>
      <Alert variant="info">
        Billing and add-ons are managed under <strong>Subscription & Plan</strong>. After you upgrade or add an add-on
        and payment is activated, this feature unlocks automatically.
      </Alert>
      {firmId ? (
        <Link
          to={`/app/${firmId}/settings/subscription`}
          className="inline-flex h-10 items-center justify-center rounded-md bg-midnight-navy px-4 text-sm font-medium text-white hover:bg-[#1f3a4d]"
        >
          {msg.cta}
        </Link>
      ) : null}
    </div>
  )
}