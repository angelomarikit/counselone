import { Link } from 'react-router-dom'
import { Mail } from 'lucide-react'
import { Alert } from '@/components/ui/alert'

export type RegistrationCompleteMode = 'verify_email' | 'existing_account' | 'error'

type Props = {
  mode: RegistrationCompleteMode
  email: string
  errorMessage?: string
}

export function RegistrationComplete({ mode, email, errorMessage }: Props) {
  if (mode === 'existing_account') {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <Alert variant="info" className="mb-6 text-left">
          An account already exists for this email. Sign in to access your workspace, or use password recovery if needed.
        </Alert>
        <Link
          to="/login"
          className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-muted-gold text-sm font-medium text-white hover:bg-[#a68850]"
        >
          Log in
        </Link>
        <Link to="/register" className="mt-4 inline-block text-sm text-slate-teal underline">
          Try a different email
        </Link>
      </div>
    )
  }

  if (mode === 'error') {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <Alert variant="error" className="mb-6 text-left">
          {errorMessage ?? 'We could not finish registration. Please try again.'}
        </Alert>
        <Link
          to="/register"
          className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-border text-sm font-medium text-midnight-navy hover:bg-warm-ivory"
        >
          Back to registration
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-lg px-6 py-16 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-muted-gold/40 bg-muted-gold/10 text-muted-gold">
        <Mail className="h-7 w-7" aria-hidden />
      </span>
      <h1 className="font-display mt-6 text-2xl font-semibold text-midnight-navy">Check your inbox</h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-teal">
        We sent a verification link to <strong className="text-midnight-navy">{email}</strong>. After you confirm your email,
        sign in and we will finish creating your firm workspace and start your 15-day trial.
      </p>
      <div className="mt-8 space-y-3">
        <Link
          to="/login"
          className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-muted-gold text-sm font-medium text-white hover:bg-[#a68850]"
        >
          I&apos;ve verified my email — Log in
        </Link>
        <Link
          to="/"
          className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-border font-medium text-midnight-navy hover:bg-warm-ivory"
        >
          Back to home
        </Link>
      </div>
    </div>
  )
}