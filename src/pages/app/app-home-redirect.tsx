import { Link, Navigate } from 'react-router-dom'
import { EmptyState } from '@/components/layout/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/features/auth/auth-context'
import { useUserFirms } from '@/features/firms/use-firm-context'
import { Alert } from '@/components/ui/alert'

export function AppHomeRedirect() {
  const { isPlatformAdmin } = useAuth()
  const { data, isLoading, error } = useUserFirms()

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

  return (
    <div className="mx-auto max-w-2xl py-10">
      <EmptyState
        title="No firm workspace yet"
        description="Your account is active, but you are not a member of any firm. Accept an invitation or ask a platform administrator to provision a firm."
      />
      {isPlatformAdmin ? (
        <div className="mt-4 text-center">
          <Link to="/platform" className="text-sm text-slate-teal hover:underline">
            Open platform administration
          </Link>
        </div>
      ) : null}
    </div>
  )
}