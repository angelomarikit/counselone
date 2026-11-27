import { Navigate } from 'react-router-dom'
import { EmptyState } from '@/components/layout/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { PILOT_SKIP_NO_WORKSPACE_SCREEN } from '@/config/auth-pilot'
import { useAuth } from '@/features/auth/auth-context'
import { useUserFirms } from '@/features/firms/use-firm-context'
import { Alert } from '@/components/ui/alert'

export function AppHomeRedirect() {
  const { isPlatformAdmin, isLoading: authLoading } = useAuth()
  const { data, isLoading, error } = useUserFirms()

  if (authLoading) {
    return (
      <div className="space-y-3 p-8">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-24 w-full max-w-xl" />
      </div>
    )
  }

  if (isPlatformAdmin) {
    return <Navigate to="/platform" replace />
  }

  if (isLoading) {
    return (
      <div className="space-y-3 p-8">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-24 w-full max-w-xl" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-8">
        <Alert variant="error">Unable to load workspaces: {error.message}</Alert>
      </div>
    )
  }

  const first = data?.[0]
  if (first) return <Navigate to={`/app/${first.firm.id}/overview`} replace />

  if (PILOT_SKIP_NO_WORKSPACE_SCREEN) {
    return (
      <div className="mx-auto max-w-lg p-8">
        <Alert variant="warning">
          This pilot account is not linked to a firm yet. Run <code>npm run seed:firm-user</code> or ask your
          platform administrator to add you to a workspace.
        </Alert>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl py-10">
      <EmptyState
        title="No firm workspace yet"
        description="Your account is active, but you are not a member of any firm. Accept an invitation or ask a platform administrator to provision a firm."
      />
    </div>
  )
}