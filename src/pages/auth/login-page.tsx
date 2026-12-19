import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { AuthLayout } from '@/components/layout/auth-layout'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PasswordInput } from '@/components/ui/password-input'
import { getPostLoginPath } from '@/config/auth-pilot'
import { useAuth } from '@/features/auth/auth-context'
import { supabase } from '@/lib/supabase'
import { formatUserError } from '@/lib/user-messages'

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
})

type FormValues = z.infer<typeof schema>

export function LoginPage() {
  const { session, isPlatformAdmin, isLoading, isConfigured } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  })

  if (session && !isLoading) {
    return <Navigate to={getPostLoginPath(isPlatformAdmin)} replace />
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null)
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: values.email.trim(),
      password: values.password,
    })
    if (signInError) {
      setError(formatUserError(signInError, 'Sign in failed. Check your email and password.'))
      return
    }
    const { data: isAdmin, error: rpcError } = await supabase.rpc('is_platform_admin')
    if (rpcError) {
      setError(formatUserError(rpcError, 'Signed in but could not load your account. Try refreshing.'))
      return
    }
    navigate(getPostLoginPath(Boolean(isAdmin)), { replace: true })
  })

  return (
    <AuthLayout
      title="Sign in to your account"
      subtitle="Pilot access only. Use the email and password issued for your firm or platform administrator account."
      footer={
        <p className="text-xs text-muted">
          <Link to="/privacy-policy" className="text-slate-teal hover:underline">
            Privacy Policy
          </Link>
          <span aria-hidden className="px-2">
            ·
          </span>
          <Link to="/terms" className="text-slate-teal hover:underline">
            Terms of Service
          </Link>
        </p>
      }
    >
      <form className="space-y-5" onSubmit={onSubmit}>
        {!isConfigured ? (
          <Alert variant="error">
            This build is missing Supabase configuration. Set <code>VITE_SUPABASE_URL</code> and{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> on Vercel (Production), then redeploy.
          </Alert>
        ) : null}
        {error ? <Alert variant="error">{error}</Alert> : null}
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@yourfirm.com"
            className="h-11"
            {...form.register('email')}
          />
          {form.formState.errors.email ? (
            <p className="text-xs text-error">{form.formState.errors.email.message}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <PasswordInput id="password" autoComplete="current-password" {...form.register('password')} />
          {form.formState.errors.password ? (
            <p className="text-xs text-error">{form.formState.errors.password.message}</p>
          ) : null}
        </div>
        <Button type="submit" className="h-11 w-full text-sm" loading={form.formState.isSubmitting}>
          Sign in
        </Button>
      </form>
    </AuthLayout>
  )
}