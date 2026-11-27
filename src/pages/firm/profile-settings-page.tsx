import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { PageHeader } from '@/components/layout/page-header'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/features/auth/auth-context'
import { supabase } from '@/lib/supabase'

const schema = z.object({
  full_name: z.string().min(2),
  phone: z.string().optional(),
  job_title: z.string().optional(),
  timezone: z.string().min(1),
})

type FormValues = z.infer<typeof schema>

export function ProfileSettingsPage() {
  const { profile, refreshProfile } = useAuth()
  const [saved, setSaved] = useState(false)

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      full_name: '',
      phone: '',
      job_title: '',
      timezone: 'UTC',
    },
  })

  useEffect(() => {
    if (!profile) return
    form.reset({
      full_name: profile.full_name ?? '',
      phone: profile.phone ?? '',
      job_title: profile.job_title ?? '',
      timezone: profile.timezone,
    })
  }, [form, profile])

  const onSubmit = form.handleSubmit(async (values) => {
    if (!profile?.id) return
    setSaved(false)
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: values.full_name.trim(),
        phone: values.phone?.trim() || null,
        job_title: values.job_title?.trim() || null,
        timezone: values.timezone.trim(),
      })
      .eq('id', profile.id)

    if (error) {
      form.setError('root', { message: error.message })
      return
    }
    await refreshProfile()
    setSaved(true)
  })

  return (
    <>
      <PageHeader title="Profile" description="Your personal account details and preferences." />
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Account</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={onSubmit}>
            {form.formState.errors.root ? (
              <Alert variant="error">{form.formState.errors.root.message}</Alert>
            ) : null}
            {saved ? <Alert variant="success">Profile saved.</Alert> : null}
            <div>
              <Label>Email</Label>
              <Input value={profile?.email ?? ''} disabled />
            </div>
            <div>
              <Label htmlFor="full_name">Full name</Label>
              <Input id="full_name" {...form.register('full_name')} />
            </div>
            <div>
              <Label htmlFor="job_title">Job title</Label>
              <Input id="job_title" {...form.register('job_title')} />
            </div>
            <div>
              <Label htmlFor="phone">Phone</Label>
              <Input id="phone" {...form.register('phone')} />
            </div>
            <div>
              <Label htmlFor="timezone">Timezone</Label>
              <Input id="timezone" {...form.register('timezone')} />
            </div>
            <Button type="submit" loading={form.formState.isSubmitting}>
              Save profile
            </Button>
          </form>
        </CardContent>
      </Card>
    </>
  )
}