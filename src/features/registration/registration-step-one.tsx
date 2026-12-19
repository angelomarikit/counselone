import { useMemo, type FormEvent, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router-dom'
import {
  Briefcase,
  Building2,
  Mail,
  MapPin,
  PencilLine,
  Phone,
  User,
  Users,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { PasswordInput } from '@/components/ui/password-input'
import { RegistrationStepIndicator } from '@/features/registration/components/registration-step-indicator'
import {
  COUNTRY_OPTIONS,
  DEFAULT_REGISTRATION_COUNTRY,
  REGISTRATION_ROLES,
  TEAM_SIZE_OPTIONS,
} from '@/features/registration/registration-constants'
import {
  passwordStrengthScore,
  registrationStepOneSchema,
  type RegistrationStepOneValues,
} from '@/features/registration/registration-schema'
import { cn } from '@/lib/utils'
import {
  REGISTRATION_BYPASS_STEP1_VALIDATION,
  type RegistrationDraft,
} from '@/lib/registration-session'

const inputClass =
  'h-11 w-full rounded-md border border-slate-teal/25 bg-surface pl-10 pr-3 text-sm text-midnight-navy placeholder:text-muted focus-visible:border-muted-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-muted-gold/40'

type Props = {
  defaultValues: Partial<RegistrationStepOneValues>
  onBackHome: () => void
  onContinue: (values: RegistrationStepOneValues, draft: RegistrationDraft) => void
}

export function RegistrationStepOne({ defaultValues, onBackHome, onContinue }: Props) {
  const form = useForm<RegistrationStepOneValues>({
    resolver: zodResolver(registrationStepOneSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      role: 'Firm Owner',
      firmName: '',
      teamSize: '2–5',
      country: DEFAULT_REGISTRATION_COUNTRY,
      currency: 'PHP',
      password: '',
      confirmPassword: '',
      goals: '',
      agreedToTerms: false,
      ...defaultValues,
    },
  })

  const password = form.watch('password')
  const strength = useMemo(() => passwordStrengthScore(password ?? ''), [password])
  const strengthLabel: string = ['', 'Weak', 'Fair', 'Strong'][strength] ?? ''

  const proceed = (values: RegistrationStepOneValues) => {
    const { password: _p, confirmPassword: _c, phone, goals, ...rest } = values
    const draft: RegistrationDraft = {
      ...rest,
      phone: phone ?? '',
      goals: goals ?? '',
    }
    onContinue(values, draft)
  }

  const submit = form.handleSubmit(proceed)

  const onFormAttempt = (e: FormEvent) => {
    e.preventDefault()
    if (REGISTRATION_BYPASS_STEP1_VALIDATION) {
      proceed(mergeStepOneTestDefaults(form.getValues()))
      return
    }
    void submit()
  }

  return (
    <div className="-mt-6 overflow-hidden rounded-2xl border border-slate-teal/20 bg-surface shadow-(--shadow-card) ring-1 ring-midnight-navy/5">
      <div className="flex h-1.5 w-full" aria-hidden>
        <span className="flex-[2] bg-muted-gold" />
        <span className="flex-[3] bg-slate-teal" />
        <span className="flex-[5] bg-midnight-navy" />
      </div>
      <div className="px-6 py-8 sm:px-8 sm:py-10">
        <div className="flex flex-col items-center text-center">
          <RegistrationStepIndicator step={1} />
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted-gold sm:text-sm">Step 1 of 2</p>
          <h1 className="font-display mt-5 text-2xl font-semibold text-midnight-navy sm:text-3xl">
            Tell us about your firm
          </h1>
          <p className="mt-2 max-w-xl text-sm text-slate-teal">
            This helps us set up your workspace and personalize your CounselOne experience.
          </p>
        </div>

        {REGISTRATION_BYPASS_STEP1_VALIDATION ? (
          <p className="mt-6 rounded-lg border border-slate-teal/25 bg-slate-teal/10 px-4 py-2 text-center text-xs text-slate-teal">
            Phase 1 testing — you can continue without completing the form.
          </p>
        ) : null}

        <form className="mx-auto mt-8 w-full space-y-6" onSubmit={onFormAttempt} noValidate>
        <FieldSection title="Personal information">
          <FormGrid>
            <Field label="Full name" required error={form.formState.errors.fullName?.message}>
              <IconField icon={User}>
                <input className={inputClass} {...form.register('fullName')} autoComplete="name" />
              </IconField>
            </Field>
            <Field label="Work email address" required error={form.formState.errors.email?.message}>
              <IconField icon={Mail}>
                <input className={inputClass} type="email" {...form.register('email')} autoComplete="email" />
              </IconField>
            </Field>
            <Field label="Contact number" error={form.formState.errors.phone?.message}>
              <IconField icon={Phone}>
                <input className={inputClass} type="tel" {...form.register('phone')} autoComplete="tel" />
              </IconField>
            </Field>
            <Field label="Role / job title" required error={form.formState.errors.role?.message}>
              <IconField icon={Briefcase}>
                <select className={inputClass} {...form.register('role')}>
                  {REGISTRATION_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </IconField>
            </Field>
          </FormGrid>
        </FieldSection>

        <FieldSection title="Firm information">
          <FormGrid>
            <Field label="Firm / company name" required error={form.formState.errors.firmName?.message}>
              <IconField icon={Building2}>
                <input className={inputClass} {...form.register('firmName')} autoComplete="organization" />
              </IconField>
            </Field>
            <Field label="Number of lawyers or staff" required error={form.formState.errors.teamSize?.message}>
              <IconField icon={Users}>
                <select className={inputClass} {...form.register('teamSize')}>
                  {TEAM_SIZE_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </IconField>
            </Field>
            <Field label="Country / region" required error={form.formState.errors.country?.message}>
              <IconField icon={MapPin}>
                <select className={inputClass} {...form.register('country')}>
                  {COUNTRY_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </IconField>
            </Field>
            <Field label="Preferred currency" required error={form.formState.errors.currency?.message}>
              <div className="flex h-11 rounded-md border border-slate-teal/25 bg-warm-ivory/60 p-0.5">
                {(['PHP', 'USD'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={cn(
                      'flex-1 rounded text-sm font-medium transition-colors',
                      form.watch('currency') === c
                        ? 'bg-midnight-navy text-white shadow-sm'
                        : 'text-slate-teal hover:bg-white/80',
                    )}
                    onClick={() => form.setValue('currency', c, { shouldValidate: true })}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </Field>
          </FormGrid>
        </FieldSection>

        <FieldSection title="Account security">
          <FormGrid>
            <Field label="Password" required error={form.formState.errors.password?.message}>
              <PasswordInput autoComplete="new-password" {...form.register('password')} />
              <PasswordStrength score={strength} label={strengthLabel} />
              <p className="text-xs text-muted">Use at least 12 characters with upper, lower and numeric characters.</p>
            </Field>
            <Field label="Confirm password" required error={form.formState.errors.confirmPassword?.message}>
              <PasswordInput autoComplete="new-password" {...form.register('confirmPassword')} />
            </Field>
          </FormGrid>
        </FieldSection>

        <FieldSection title="Additional information">
          <Field label="What do you want to manage with CounselOne?" error={form.formState.errors.goals?.message}>
            <IconField icon={PencilLine} multiline>
              <textarea
                className={cn(inputClass, 'h-28 resize-y py-3 pl-10')}
                {...form.register('goals')}
                rows={4}
              />
            </IconField>
          </Field>
        </FieldSection>

        <div className="space-y-2">
          <label className="flex cursor-pointer items-start gap-3 text-sm text-midnight-navy">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 rounded border-border accent-muted-gold"
              {...form.register('agreedToTerms')}
            />
            <span>
              I agree to the CounselOne{' '}
              <Link to="/terms" className="text-slate-teal underline" target="_blank" rel="noopener noreferrer">
                Terms of Service
              </Link>{' '}
              and{' '}
              <Link to="/privacy-policy" className="text-slate-teal underline" target="_blank" rel="noopener noreferrer">
                Privacy Policy
              </Link>
              .
            </span>
          </label>
          {form.formState.errors.agreedToTerms ? (
            <p className="text-xs text-red-600">{form.formState.errors.agreedToTerms.message}</p>
          ) : null}
        </div>

        <div className="flex flex-col-reverse items-stretch gap-3 rounded-xl border border-slate-teal/15 bg-warm-ivory/70 px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
          <Button type="button" variant="ghost" onClick={onBackHome} className="sm:w-auto">
            Back to home
          </Button>
          <Button type="submit" className="bg-muted-gold text-white hover:bg-[#a68850] sm:min-w-[14rem]">
            Continue to plan selection →
          </Button>
        </div>
        </form>

        <p className="mx-auto mt-6 text-center text-sm text-muted">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-slate-teal underline hover:text-midnight-navy">
            Log in
          </Link>
        </p>
      </div>
    </div>
  )
}

function FieldSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-teal/15 bg-gradient-to-br from-warm-ivory/90 to-surface p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-midnight-navy">
        <span className="h-4 w-1 shrink-0 rounded-full bg-muted-gold" aria-hidden />
        <span className="text-muted-gold">{title}</span>
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function FormGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2">{children}</div>
}

function Field({
  label,
  required,
  error,
  children,
}: {
  label: string
  required?: boolean
  error?: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-midnight-navy">
        {label}
        {required ? <span className="text-red-600"> *</span> : null}
      </Label>
      {children}
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  )
}

function IconField({
  icon: Icon,
  children,
  multiline,
}: {
  icon: React.ComponentType<{ className?: string }>
  children: React.ReactNode
  multiline?: boolean
}) {
  return (
    <div className="relative">
      <Icon
        className={cn(
          'pointer-events-none absolute left-3 h-4 w-4 text-muted-gold/90',
          multiline ? 'top-3.5' : 'top-1/2 -translate-y-1/2',
        )}
        aria-hidden
      />
      {children}
    </div>
  )
}

function mergeStepOneTestDefaults(
  partial: Partial<RegistrationStepOneValues>,
): RegistrationStepOneValues {
  const password = partial.password?.trim() || 'PreviewPass1234'
  return {
    fullName: partial.fullName?.trim() || 'Preview User',
    email: partial.email?.trim() || 'preview@example.com',
    phone: partial.phone ?? '',
    role: partial.role ?? 'Firm Owner',
    firmName: partial.firmName?.trim() || 'Preview Firm',
    teamSize: partial.teamSize ?? '2–5',
    country: partial.country ?? DEFAULT_REGISTRATION_COUNTRY,
    currency: partial.currency ?? 'PHP',
    password,
    confirmPassword: partial.confirmPassword?.trim() || password,
    goals: partial.goals ?? '',
    agreedToTerms: true,
  }
}

function PasswordStrength({ score, label }: { score: number; label: string }) {
  if (!label) return null
  return (
    <div className="mt-2 space-y-1">
      <div className="flex gap-1">
        {[1, 2, 3].map((i) => (
          <span
            key={i}
            className={cn('h-1 flex-1 rounded-full bg-border', i <= score && 'bg-muted-gold')}
          />
        ))}
      </div>
      <p className="text-xs text-muted">Password strength: {label}</p>
    </div>
  )
}