import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { AuthLayout } from '@/components/layout/auth-layout'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { supabase } from '@/lib/supabase'

const schema = z.object({ email: z.string().email() })
type FormValues = z.infer<typeof schema>

export function ForgotPasswordPage() {
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: '' } })

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null)
    setMessage(null)
    const redirectTo = `${window.location.origin}/login`
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(values.email.trim(), {
      redirectTo,
    })
    if (resetError) {
      setError(resetError.message)
      return
    }
    setMessage('If an account exists for this email, password recovery instructions have been sent.')
  })

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="We'll email you a secure link to choose a new password."
      footer={
        <Link to="/login" className="font-medium text-slate-teal hover:text-midnight-navy">
          ← Back to sign in
        </Link>
      }
    >
      <form className="space-y-5" onSubmit={onSubmit}>
        {error ? <Alert variant="error">{error}</Alert> : null}
        {message ? <Alert variant="success">{message}</Alert> : null}
        <div className="space-y-1.5">
          <Label htmlFor="email">Work email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@yourfirm.com"
            className="h-11"
            {...form.register('email')}
          />
        </div>
        <Button type="submit" className="h-11 w-full" loading={form.formState.isSubmitting}>
          Send recovery link
        </Button>
      </form>
    </AuthLayout>
  )
}