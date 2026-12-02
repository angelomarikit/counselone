import { Link } from 'react-router-dom'
import { AuthLayout } from '@/components/layout/auth-layout'
export function OnboardingPausedPage() {
  return (
    <AuthLayout
      title="Onboarding is paused"
      subtitle="Invitation acceptance is temporarily unavailable. Sign in with an existing account or contact your platform administrator."
    >
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-muted">
          If you already have a workspace account, use the login page. For access issues, contact your CounselOne
          administrator.
        </p>
        <Link
          to="/login"
          className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-midnight-navy bg-midnight-navy px-5 text-sm font-medium text-white hover:bg-[#1f3a4d]"
        >
          Back to sign in
        </Link>
      </div>
    </AuthLayout>
  )
}