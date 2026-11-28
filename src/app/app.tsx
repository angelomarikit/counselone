import { RouterProvider } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '@/features/auth/auth-context'
import { RegistrationProvisioningResume } from '@/features/registration/registration-provisioning-resume'
import { queryClient } from '@/lib/query-client'
import { router } from '@/app/router'

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RegistrationProvisioningResume />
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  )
}