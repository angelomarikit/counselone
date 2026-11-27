import { Navigate } from 'react-router-dom'
import { AppLoader } from '@/components/layout/app-loader'
import { getPostLoginPath } from '@/config/auth-pilot'
import { useAuth } from '@/features/auth/auth-context'

/** Resolves `/` and unknown paths to the correct pilot landing after auth bootstrap. */
export function PostLoginEntry() {
  const { session, isLoading, isPlatformAdmin, isConfigured } = useAuth()

  if (!isConfigured) {
    return <Navigate to="/login" replace />
  }

  if (isLoading) {
    return <AppLoader label="Preparing your workspace…" />
  }

  if (!session) {
    return <Navigate to="/login" replace />
  }

  return <Navigate to={getPostLoginPath(isPlatformAdmin)} replace />
}