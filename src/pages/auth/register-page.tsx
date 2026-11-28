import { useCallback, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { MarketingWordmark } from '@/features/marketing/components/marketing-wordmark'
import { MARKETING_CONTAINER } from '@/features/marketing/components/marketing-section'
import { RegistrationMarketingAside } from '@/features/registration/components/registration-marketing-aside'
import {
  RegistrationComplete,
  type RegistrationCompleteMode,
} from '@/features/registration/registration-complete'
import { submitSelfServiceRegistration } from '@/features/registration/registration-api'
import { RegistrationStepOne } from '@/features/registration/registration-step-one'
import { RegistrationStepTwo } from '@/features/registration/registration-step-two'
import type { RegistrationStepOneValues } from '@/features/registration/registration-schema'
import {
  loadRegistrationDraft,
  loadRegistrationPricing,
  PENDING_PROVISION_KEY,
  saveRegistrationDraft,
  saveRegistrationPricing,
  type RegistrationDraft,
} from '@/lib/registration-session'
import { type PricingSelection } from '@/lib/marketing-pricing'
import { useAuth } from '@/features/auth/auth-context'

type RegisterStep = 1 | 2 | 'complete'

const DEFAULT_PRICING: PricingSelection = {
  packageId: 'professional',
  seats: 10,
  addonIds: [],
  billing: 'monthly',
  currency: 'PHP',
}

export function RegisterPage() {
  const { session, isLoading } = useAuth()
  const navigate = useNavigate()
  const [step, setStep] = useState<RegisterStep>(1)
  const [completeMode, setCompleteMode] = useState<RegistrationCompleteMode>('verify_email')
  const [completeEmail, setCompleteEmail] = useState('')
  const [completeError, setCompleteError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [draft, setDraft] = useState<Partial<RegistrationDraft>>(() => loadRegistrationDraft() ?? {})
  const [accountSecrets, setAccountSecrets] = useState({ password: '', confirmPassword: '' })
  const [pricing, setPricing] = useState<PricingSelection>(() => {
    const fromLanding = loadRegistrationPricing()
    const merged = { ...DEFAULT_PRICING, ...fromLanding }
    if (draft.currency === 'USD' || draft.currency === 'PHP') {
      merged.currency = draft.currency
    }
    return merged
  })

  const stepOneDefaults = useMemo(
    () => ({ ...draft, ...accountSecrets }),
    [draft, accountSecrets],
  )

  const pendingProvision = typeof sessionStorage !== 'undefined' && sessionStorage.getItem(PENDING_PROVISION_KEY) === '1'

  if (session && !isLoading && !pendingProvision && step !== 'complete') {
    return <Navigate to="/app" replace />
  }

  const onContinueStepOne = useCallback(
    (values: RegistrationStepOneValues, saved: RegistrationDraft) => {
      setDraft(saved)
      setAccountSecrets({ password: values.password, confirmPassword: values.confirmPassword })
      saveRegistrationDraft(saved)
      setPricing((p) => ({ ...p, currency: values.currency }))
      setStep(2)
    },
    [],
  )

  const onPricingChange = (next: PricingSelection) => {
    setPricing(next)
    saveRegistrationPricing(next)
  }

  const buildAccountPayload = (): RegistrationStepOneValues | null => {
    if (!draft.fullName || !draft.email || !draft.firmName || !draft.role || !draft.teamSize || !draft.country) {
      return null
    }
    if (!accountSecrets.password) return null
    return {
      fullName: draft.fullName,
      email: draft.email,
      phone: draft.phone,
      role: draft.role as RegistrationStepOneValues['role'],
      firmName: draft.firmName,
      teamSize: draft.teamSize as RegistrationStepOneValues['teamSize'],
      country: draft.country as RegistrationStepOneValues['country'],
      currency: draft.currency ?? 'PHP',
      password: accountSecrets.password,
      confirmPassword: accountSecrets.confirmPassword || accountSecrets.password,
      goals: draft.goals,
      agreedToTerms: true,
    }
  }

  const onStartTrial = async () => {
    const account = buildAccountPayload()
    if (!account) {
      setCompleteMode('error')
      setCompleteError('Complete step 1 with a valid password before starting your trial.')
      setStep('complete')
      return
    }

    setIsSubmitting(true)
    setCompleteError(null)
    try {
      const result = await submitSelfServiceRegistration({ account, pricing })
      if (result.status === 'provisioned') {
        navigate(`/app/${result.firmId}/overview`, { replace: true })
        return
      }
      if (result.status === 'existing_account') {
        setCompleteMode('existing_account')
        setStep('complete')
        return
      }
      setCompleteEmail(result.email)
      setCompleteMode('verify_email')
      setStep('complete')
    } catch (err) {
      setCompleteMode('error')
      setCompleteError(err instanceof Error ? err.message : 'Registration failed.')
      setStep('complete')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-warm-ivory">
      <header className="border-b border-midnight-navy/15 bg-surface px-4 py-4 shadow-sm">
        <div className={MARKETING_CONTAINER + ' flex items-center justify-between gap-4'}>
          <Link to="/">
            <MarketingWordmark />
          </Link>
          {step !== 'complete' ? (
            <span className="rounded-full border border-muted-gold/35 bg-muted-gold/15 px-3 py-1 text-xs font-semibold text-midnight-navy sm:text-sm">
              Step {step} of 2
            </span>
          ) : (
            <span className="rounded-full border border-slate-teal/30 bg-slate-teal/10 px-3 py-1 text-xs font-medium text-slate-teal sm:text-sm">
              Registration
            </span>
          )}
        </div>
      </header>

      {step === 'complete' ? (
        <RegistrationComplete mode={completeMode} email={completeEmail} errorMessage={completeError ?? undefined} />
      ) : (
        <main className="w-full flex-1 bg-warm-ivory">
          <RegistrationMarketingAside step={step} />
          <div
            className={
              step === 1
                ? 'relative z-10 mx-auto w-full max-w-4xl px-4 pb-12 sm:px-6'
                : 'mx-auto w-full max-w-7xl px-4 pb-12 sm:px-6'
            }
          >
            {step === 1 ? (
              <RegistrationStepOne
                defaultValues={stepOneDefaults as Partial<RegistrationStepOneValues>}
                onBackHome={() => navigate('/')}
                onContinue={onContinueStepOne}
              />
            ) : (
              <RegistrationStepTwo
                selection={pricing}
                onChange={onPricingChange}
                onBack={() => setStep(1)}
                onStartTrial={onStartTrial}
                isSubmitting={isSubmitting}
              />
            )}
          </div>
        </main>
      )}
    </div>
  )
}