import { Navigate, useLocation } from 'react-router-dom'
import { useFirm } from '@/features/firms/firm-provider'
import { useFirmPlanEntitlements } from '@/features/subscription/use-firm-plan-entitlements'
import { isPathAllowedWhenBillingLocked } from '@/lib/plan-entitlements'
import { AppLoader } from '@/components/layout/app-loader'

/** When trial expired or billing suspended, only subscription/settings remain reachable. */
export function FirmPlanRouteGuard({ children }: { children: React.ReactNode }) {
  const { firmId } = useFirm()
  const location = useLocation()
  const { query, workspaceLocked } = useFirmPlanEntitlements(firmId)

  if (!firmId) return <>{children}</>
  if (query.isLoading && !query.data) {
    return <AppLoader variant="content" label="Checking subscription access…" />
  }

  if (workspaceLocked && !isPathAllowedWhenBillingLocked(location.pathname, firmId)) {
    return <Navigate to={`/app/${firmId}/settings/subscription`} replace />
  }

  return <>{children}</>
}