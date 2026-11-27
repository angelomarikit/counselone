import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/features/auth/auth-context'
import { AppLoader } from '@/components/layout/app-loader'
import { Alert } from '@/components/ui/alert'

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
    return <AppLoader label="Signing you in…" />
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