import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { resumePendingTrialProvisioning } from '@/features/registration/registration-api'
import { PENDING_PROVISION_KEY } from '@/lib/registration-session'
import { useAuth } from '@/features/auth/auth-context'

/** After email verification + sign-in, completes pending trial workspace provisioning. */
export function RegistrationProvisioningResume() {
  const { session, isLoading } = useAuth()
  const navigate = useNavigate()
  const started = useRef(false)

  useEffect(() => {
    if (isLoading || !session || started.current) return
    if (sessionStorage.getItem(PENDING_PROVISION_KEY) !== '1') return

    started.current = true
    void (async () => {
      try {
        const result = await resumePendingTrialProvisioning()
        if (result?.status === 'provisioned') {
          navigate(`/app/${result.firmId}/overview`, { replace: true })
        }
      } catch {
        /* User can retry from /register or support */
      }
    })()
  }, [isLoading, navigate, session])

  return null
}