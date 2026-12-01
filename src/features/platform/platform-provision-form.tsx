import { useState, type ReactNode } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Building2, Check, Copy, Shield } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CurrencySelect } from '@/components/ui/currency-select'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { sendInvitationEmail } from '@/lib/send-invitation-email'
import { supabase } from '@/lib/supabase'

const schema = z.object({
  name: z.string().min(2, 'Firm name is required'),
  slug: z
    .string()
    .min(2)
    .regex(/^[a-z0-9-]+$/, 'Lowercase letters, numbers and hyphens only'),
  owner_email: z.string().email('Enter a valid email'),
  legal_name: z.string().optional(),
  default_currency: z.string().length(3, 'Use a 3-letter currency code'),
  timezone: z.string().min(1, 'Timezone is required'),
})

type FormValues = z.infer<typeof schema>

function slugifyName(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

export function PlatformProvisionForm() {
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [emailSent, setEmailSent] = useState(false)

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      slug: '',
      owner_email: '',
      legal_name: '',
      default_currency: 'PHP',
      timezone: 'Asia/Manila',
    },
  })

  const onNameBlur = () => {
    const name = form.getValues('name')
    const slug = form.getValues('slug')
    if (name && !slug) {
      form.setValue('slug', slugifyName(name), { shouldValidate: true })
    }
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null)
    setResult(null)
    setCopied(false)
    setEmailSent(false)
    const { data, error: rpcError } = await supabase.rpc('provision_firm', {
      p_name: values.name.trim(),
      p_slug: values.slug.trim(),
      p_owner_email: values.owner_email.trim(),
      p_legal_name: values.legal_name?.trim() || undefined,
      p_default_currency: values.default_currency.toUpperCase(),
      p_timezone: values.timezone.trim(),
    })
    if (rpcError) {
      setError(rpcError.message)
      return
    }
    const token = (data as { invitation_token?: string } | null)?.invitation_token
    if (token) {
      const mail = await sendInvitationEmail({
        to: values.owner_email.trim(),
        token,
        firmName: values.name.trim(),
      })
      setEmailSent(mail.ok)
    }
    setResult(
      token
        ? `${window.location.origin}/invite/accept?token=${token}`
        : 'Firm provisioned. Check invitation records.',
    )
    form.reset({
      name: '',
      slug: '',
      owner_email: '',
      legal_name: '',
      default_currency: 'PHP',
      timezone: 'Asia/Manila',
    })
  })

  const copyLink = async () => {
    if (!result || !result.startsWith('http')) return
    await navigator.clipboard.writeText(result)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0">
      <div className="flex flex-col gap-8 xl:flex-row xl:items-start xl:gap-10">
        <div className="min-w-0 w-full flex-1 xl:max-w-3xl">
          <Card className="overflow-visible shadow-(--shadow-auth)">
            <CardHeader className="border-b border-border px-6 py-5 sm:px-8">
              <div className="flex items-start gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-midnight-navy to-slate-teal text-white">
                  <Building2 className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <CardTitle className="text-xl">New firm workspace</CardTitle>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">
                    Creates an isolated tenant and sends a managing-partner invitation link.
                  </p>
                </div>
              </div>
            </CardHeader>

            <CardContent className="px-6 py-6 sm:px-8 sm:py-8">
              {error ? (
                <Alert variant="error" className="mb-6">
                  {error}
                </Alert>
              ) : null}

              <form className="space-y-8" onSubmit={onSubmit}>
                <FormSection title="Firm identity">
                  <Field>
                    <Label htmlFor="name">Display name</Label>
                    <Input
                      id="name"
                      className="h-11 w-full"
                      placeholder="e.g. Acme Law Offices"
                      {...form.register('name', { onBlur: onNameBlur })}
                    />
                    <FieldError message={form.formState.errors.name?.message} />
                  </Field>
                  <TwoColGrid>
                    <Field>
                      <Label htmlFor="slug">Workspace slug</Label>
                      <Input
                        id="slug"
                        className="h-11 w-full font-mono text-sm"
                        placeholder="acme-law"
                        {...form.register('slug')}
                      />
                      <p className="text-xs text-muted">Lowercase, unique — used in workspace URLs.</p>
                      <FieldError message={form.formState.errors.slug?.message} />
                    </Field>
                    <Field>
                      <Label htmlFor="legal_name">Legal name</Label>
                      <Input
                        id="legal_name"
                        className="h-11 w-full"
                        placeholder="Optional — registered entity name"
                        {...form.register('legal_name')}
                      />
                    </Field>
                  </TwoColGrid>
                </FormSection>

                <FormSection title="Managing partner">
                  <Field>
                    <Label htmlFor="owner_email">Invitation email</Label>
                    <Input
                      id="owner_email"
                      type="email"
                      className="h-11 w-full"
                      placeholder="partner@firm.com"
                      autoComplete="email"
                      {...form.register('owner_email')}
                    />
                    <p className="text-xs text-muted">Must match the email they use when accepting the invite.</p>
                    <FieldError message={form.formState.errors.owner_email?.message} />
                  </Field>
                </FormSection>

                <FormSection title="Regional defaults">
                  <TwoColGrid>
                    <Field>
                      <Label htmlFor="default_currency">Default currency</Label>
                      <Controller
                        name="default_currency"
                        control={form.control}
                        render={({ field }) => (
                          <CurrencySelect
                            id="default_currency"
                            value={field.value}
                            onChange={field.onChange}
                            showSearch
                          />
                        )}
                      />
                      <FieldError message={form.formState.errors.default_currency?.message} />
                    </Field>
                    <Field>
                      <Label htmlFor="timezone">Timezone</Label>
                      <Input
                        id="timezone"
                        className="h-11 w-full"
                        placeholder="Asia/Manila"
                        {...form.register('timezone')}
                      />
                    </Field>
                  </TwoColGrid>
                </FormSection>

                <div className="flex flex-col gap-4 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-muted">You will receive a copyable invitation link on success.</p>
                  <Button
                    type="submit"
                    className="h-11 w-full shrink-0 sm:w-auto sm:min-w-[240px]"
                    loading={form.formState.isSubmitting}
                  >
                    Provision firm workspace
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        <aside className="min-w-0 w-full shrink-0 xl:w-[360px]">
          <div className="space-y-5 xl:sticky xl:top-6">
            {result ? (
              <Card className="border-success/25 bg-gradient-to-b from-success/5 to-surface">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Check className="h-4 w-4 text-success" />
                    Workspace provisioned
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm text-muted">
                    {emailSent
                      ? 'Invitation email sent via Resend. You can still copy the link below.'
                      : 'Share this link with the managing partner (or configure Resend to email it automatically).'}
                  </p>
                  <InviteLinkBlock>{result}</InviteLinkBlock>
                  {result.startsWith('http') ? (
                    <Button type="button" variant="secondary" className="h-11 w-full" onClick={() => void copyLink()}>
                      {copied ? (
                        <>
                          <Check className="h-4 w-4" /> Copied to clipboard
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" /> Copy invitation link
                        </>
                      )}
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            ) : (
              <Card className="border-border bg-surface">
                <CardHeader>
                  <CardTitle className="text-base">What happens next</CardTitle>
                </CardHeader>
                <CardContent>
                  <ol className="space-y-5 text-sm">
                    <GuidanceStep n={1} title="Workspace created">
                      Firm record, slug, and defaults with tenant RLS.
                    </GuidanceStep>
                    <GuidanceStep n={2} title="Invitation generated">
                      Secure token hashed and tied to the partner email.
                    </GuidanceStep>
                    <GuidanceStep n={3} title="Partner onboarding">
                      They accept the invite and receive managing partner access.
                    </GuidanceStep>
                  </ol>
                </CardContent>
              </Card>
            )}

            <div className="rounded-xl border border-border bg-midnight-navy p-5 text-sm text-white/80">
              <div className="flex gap-3">
                <Shield className="h-5 w-5 shrink-0 text-muted-gold" aria-hidden />
                <div>
                  <p className="font-medium text-white">Separation of duties</p>
                  <p className="mt-1.5 leading-relaxed text-white/65">
                    Platform admins provision firms only — no automatic access to client matters or files.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}

function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-border/80 bg-warm-ivory/40 p-5 sm:p-6">
      <h3 className="mb-4 text-xs font-semibold tracking-[0.15em] text-slate-teal uppercase">{title}</h3>
      <div className="space-y-4">{children}</div>
    </section>
  )
}

function TwoColGrid({ children }: { children: ReactNode }) {
  return <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">{children}</div>
}

function Field({ children }: { children: ReactNode }) {
  return <div className="min-w-0 space-y-1.5">{children}</div>
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return <p className="text-xs text-error">{message}</p>
}

function InviteLinkBlock({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-warm-ivory p-3">
      <code className="block break-all text-xs leading-relaxed text-midnight-navy">{children}</code>
    </div>
  )
}

function GuidanceStep({ n, title, children }: { n: number; title: string; children: string }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-midnight-navy text-xs font-semibold text-white">
        {n}
      </span>
      <div className="min-w-0">
        <p className="font-medium text-midnight-navy">{title}</p>
        <p className="mt-0.5 leading-relaxed text-muted">{children}</p>
      </div>
    </li>
  )
}