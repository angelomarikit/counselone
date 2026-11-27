import { Navigate } from 'react-router-dom'
import { Skeleton } from '@/components/ui/skeleton'
import { getPostLoginPath } from '@/config/auth-pilot'
import { useAuth } from '@/features/auth/auth-context'

/** Resolves `/` and unknown paths to the correct pilot landing after auth bootstrap. */
export function PostLoginEntry() {
  const { session, isLoading, isPlatformAdmin, isConfigured } = useAuth()

  if (!isConfigured) {
    return <Navigate to="/login" replace />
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
    return <Navigate to="/login" replace />
  }

  return <Navigate to={getPostLoginPath(isPlatformAdmin)} replace />
}