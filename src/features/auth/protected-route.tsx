import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/features/auth/auth-context'
import { Alert } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'

export function ProtectedRoute() {
  const { session, isLoading, isConfigured, profile } = useAuth()
  const location = useLocation()

  if (!isConfigured) {
    return (
      <div className="mx-auto max-w-lg p-8">
        <Alert variant="warning">
          Supabase is not configured. Copy <code>.env.example</code> to <code>.env.local</code> and
          set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>, then restart
          the dev server.
        </Alert>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="space-y-3 p-8">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
      </div>
    )
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (profile && !profile.is_active) {
    return (
      <div className="mx-auto max-w-lg p-8">
        <Alert variant="error">Your account has been deactivated. Contact your firm administrator.</Alert>
      </div>
    )
  }

  return <Outlet />
}