import { Outlet } from 'react-router-dom'
import { AppLoader } from '@/components/layout/app-loader'
import { useAuth } from '@/features/auth/auth-context'
import { Alert } from '@/components/ui/alert'

export function PlatformRoute() {
  const { isPlatformAdmin, isLoading } = useAuth()

  if (isLoading) {
    return <AppLoader label="Loading platform console…" />
  }

  if (!isPlatformAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-warm-ivory p-8">
        <div className="max-w-md">
          <Alert variant="error">Platform administrator access is required.</Alert>
        </div>
      </div>
    )
  }

  return <Outlet />
}