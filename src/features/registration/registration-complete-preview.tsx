import { Link } from 'react-router-dom'
import { Mail, Sparkles } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

type Props = {
  email: string
  onPreviewDashboard: () => void
}

export function RegistrationCompletePreview({ email, onPreviewDashboard }: Props) {
  return (
    <div className="mx-auto max-w-lg px-6 py-16 text-center">
      <Alert variant="info" className="mb-8 text-left">
        <strong>Phase 1 design preview.</strong> No account or workspace was created. Backend registration opens in Phase 2 after
        your approval.
      </Alert>
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-muted-gold/40 bg-muted-gold/10 text-muted-gold">
        <Mail className="h-7 w-7" aria-hidden />
      </span>
      <h1 className="font-display mt-6 text-2xl font-semibold text-midnight-navy">Check your inbox</h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-teal">
        When registration is live, we will send a verification link to <strong className="text-midnight-navy">{email}</strong>.
        Confirm your email to provision your firm workspace and start the 15-day trial.
      </p>
      <div className="mt-8 space-y-3">
        <Button type="button" className="w-full bg-muted-gold text-white hover:bg-[#a68850]" onClick={onPreviewDashboard}>
          <Sparkles className="mr-2 h-4 w-4" />
          Preview dashboard trial bar
        </Button>
        <Link
          to="/"
          className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-border font-medium text-midnight-navy hover:bg-warm-ivory"
        >
          Back to home
        </Link>
        <p className="text-xs text-muted">
          Signed in users can open the workspace to see the trial announcement bar preview. Others can sign in with an existing
          pilot account.
        </p>
        <Link to="/login" className="text-sm font-medium text-slate-teal underline">
          Log in to existing workspace
        </Link>
      </div>
    </div>
  )
}