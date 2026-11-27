import { useCallback, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { AuthLayout } from '@/components/layout/auth-layout'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PasswordInput } from '@/components/ui/password-input'
import { useAuth } from '@/features/auth/auth-context'
import { supabase } from '@/lib/supabase'

const signupSchema = z
  .object({
    fullName: z.string().min(2, 'Enter your full name'),
    email: z.string().email(),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

type SignupValues = z.infer<typeof signupSchema>

export function AcceptInvitePage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const navigate = useNavigate()
  const { session, user, isPlatformAdmin } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const form = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { fullName: '', email: '', password: '', confirmPassword: '' },
  })

  const acceptInvitation = useCallback(
    async (rawToken: string, adminOverride = false) => {
      setError(null)
      const { data, error: rpcError } = await supabase.rpc(
        adminOverride ? 'accept_firm_invitation_admin_override' : 'accept_firm_invitation',
        { p_raw_token: rawToken },
      )
      if (rpcError) {
        setError(rpcError.message)
        return
      }
      const firmId = (data as { firm_id?: string } | null)?.firm_id
      setSuccess('Invitation accepted. Redirecting to your workspace…')
      if (firmId) navigate(`/app/${firmId}/overview`, { replace: true })
    },
    [navigate],
  )

  const onSignup = form.handleSubmit(async (values) => {
    setError(null)
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: values.email.trim(),
      password: values.password,
      options: { data: { full_name: values.fullName.trim() } },
    })
    if (signUpError) {
      setError(signUpError.message)
      return
    }
    if (data.session) {
      await acceptInvitation(token)
      return
    }
    setSuccess(
      'Account created. Confirm your email if required by your Supabase project, then sign in and open this invitation link again.',
    )
  })

  if (!token) {
    return (
      <AuthLayout title="Invalid invitation">
        <Alert variant="error">This invitation link is missing a token.</Alert>
        <p className="mt-4 text-sm">
          <Link to="/login" className="text-slate-teal hover:underline">
            Sign in
          </Link>
        </p>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Accept firm invitation"
      subtitle="Create an account with the invited email address, or sign in if you already have one."
    >
      {error ? <Alert variant="error">{error}</Alert> : null}
      {success ? <Alert variant="success">{success}</Alert> : null}

      {session && user ? (
        <div className="space-y-4">
          <p className="text-sm text-muted">
            Signed in as <strong>{user.email}</strong>. Confirm to join the firm workspace.
          </p>
          <Button type="button" onClick={() => void acceptInvitation(token)}>
            Accept invitation
          </Button>
          {isPlatformAdmin ? (
            <div className="rounded-lg border border-border bg-warm-ivory/50 p-3">
              <p className="mb-2 text-xs text-muted">
                Testing only: your sign-in email does not match the invitation? Platform admins can join
                with the invited role anyway.
              </p>
              <Button type="button" variant="secondary" onClick={() => void acceptInvitation(token, true)}>
                Join workspace (platform admin override)
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
        <form className="space-y-5" onSubmit={onSignup}>
          <div className="space-y-1.5">
            <Label htmlFor="fullName">Full name</Label>
            <Input id="fullName" className="h-11" {...form.register('fullName')} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="email">Invited email</Label>
            <Input id="email" type="email" autoComplete="email" className="h-11" {...form.register('email')} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <PasswordInput id="password" autoComplete="new-password" {...form.register('password')} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirmPassword">Confirm password</Label>
            <PasswordInput
              id="confirmPassword"
              autoComplete="new-password"
              {...form.register('confirmPassword')}
            />
          </div>
          <Button type="submit" className="h-11 w-full" loading={form.formState.isSubmitting}>
            Create account & continue
          </Button>
          <p className="text-center text-sm text-muted">
            Already have an account?{' '}
            <Link to="/login" className="text-slate-teal hover:underline">
              Sign in
            </Link>
          </p>
        </form>
      )}
    </AuthLayout>
  )
}