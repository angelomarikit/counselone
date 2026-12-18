import { Building2, Mail, Phone, Plus, Trash2, User, Users, X } from 'lucide-react'
import { useFieldArray, type UseFormReturn } from 'react-hook-form'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { ContactFormValues } from '@/lib/validations/contact'
import { cn } from '@/lib/utils'

export function ContactCreateModal({
  open,
  error,
  form,
  onSubmit,
  onClose,
  title = 'New contact',
  description = 'Add a person or organization to your firm directory for matters and intake.',
  submitLabel = 'Save contact',
}: {
  open: boolean
  error: string | null
  form: UseFormReturn<ContactFormValues>
  onSubmit: () => void
  onClose: () => void
  title?: string
  description?: string
  submitLabel?: string
}) {
  const personsArray = useFieldArray({ control: form.control, name: 'persons' })

  if (!open) return null

  const kind = form.watch('kind')
  const isClient = form.watch('is_client')

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-midnight-navy/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-contact-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="contact-modal w-full max-w-2xl overflow-hidden rounded-2xl border border-border/80 bg-surface shadow-(--shadow-elevated)">
        <div className="flex items-start justify-between gap-4 border-b border-border/70 bg-warm-ivory/50 px-6 py-5">
          <div className="flex gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-teal/10 text-slate-teal">
              <User className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <h2 id="new-contact-title" className="text-xl font-semibold tracking-tight text-midnight-navy">
                {title}
              </h2>
              <p className="mt-0.5 text-sm text-muted">{description}</p>
            </div>
          </div>
          <button
            type="button"
            className="rounded-lg p-2 text-muted transition-colors hover:bg-surface hover:text-midnight-navy"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          className="max-h-[min(70vh,640px)] overflow-y-auto px-6 py-5"
          onSubmit={(e) => {
            e.preventDefault()
            onSubmit()
          }}
        >
          {error ? <Alert variant="error" className="mb-4">{error}</Alert> : null}

          <ModalSection title="Contact type">
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  {
                    value: 'person' as const,
                    label: 'Person',
                    desc: 'Individual client, witness, or counsel',
                    icon: User,
                  },
                  {
                    value: 'organization' as const,
                    label: 'Organization',
                    desc: 'Company, agency, or institution',
                    icon: Building2,
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon
                const selected = kind === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => form.setValue('kind', opt.value, { shouldValidate: true })}
                    className={cn(
                      'flex gap-3 rounded-xl border p-4 text-left transition-colors',
                      selected
                        ? 'border-slate-teal bg-slate-teal/5 ring-1 ring-slate-teal/25'
                        : 'border-border hover:border-slate-teal/35',
                    )}
                  >
                    <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', selected ? 'text-slate-teal' : 'text-muted')} />
                    <div>
                      <p className="font-semibold text-midnight-navy">{opt.label}</p>
                      <p className="mt-0.5 text-xs text-muted">{opt.desc}</p>
                    </div>
                  </button>
                )
              })}
            </div>
          </ModalSection>

          <ModalSection title="Identity">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className={cn(kind === 'organization' && 'sm:col-span-2')}>
                <Label htmlFor="display_name">
                  {kind === 'organization' ? 'Organization name' : 'Full name'}
                </Label>
                <Input
                  id="display_name"
                  className="h-11"
                  placeholder={kind === 'organization' ? 'Acme Corporation' : 'Juan Dela Cruz'}
                  {...form.register('display_name')}
                />
                {form.formState.errors.display_name ? (
                  <p className="mt-1 text-xs text-deep-burgundy">{form.formState.errors.display_name.message}</p>
                ) : null}
              </div>
              {kind === 'person' ? (
                <>
                  <div>
                    <Label htmlFor="organization_name">Company / employer</Label>
                    <Input
                      id="organization_name"
                      className="h-11"
                      placeholder="Optional"
                      {...form.register('organization_name')}
                    />
                  </div>
                  <div>
                    <Label htmlFor="job_title">Job title</Label>
                    <Input
                      id="job_title"
                      className="h-11"
                      placeholder="e.g. General Counsel"
                      {...form.register('job_title')}
                    />
                  </div>
                </>
              ) : null}
            </div>
          </ModalSection>

          <ModalSection title="Contact details">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="email" className="flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-muted" aria-hidden />
                  Email
                </Label>
                <Input
                  id="email"
                  type="email"
                  className="h-11"
                  placeholder="name@example.com"
                  {...form.register('email')}
                />
                {form.formState.errors.email ? (
                  <p className="mt-1 text-xs text-deep-burgundy">{form.formState.errors.email.message}</p>
                ) : (
                  <p className="mt-1 text-xs text-muted">
                    Billing emails use this address for matters where this contact is the client.
                  </p>
                )}
              </div>
              <div>
                <Label htmlFor="phone" className="flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-muted" aria-hidden />
                  Phone
                </Label>
                <Input id="phone" className="h-11" placeholder="+63 9XX XXX XXXX" {...form.register('phone')} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="notes">Internal notes</Label>
                <textarea
                  id="notes"
                  className="min-h-[88px] w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
                  placeholder="Relationship, referral source, or handling instructions (firm-only)."
                  {...form.register('notes')}
                />
              </div>
            </div>
          </ModalSection>

          {form.watch('is_client') ? (
            <ModalSection title="Billing settings">
              <p className="mb-3 text-xs text-muted">
                Default rate and currency for draft billing when this contact is the matter client. Authorized users can
                override the rate when preparing a statement.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="default_hourly_rate">Default hourly billing rate</Label>
                  <Input
                    id="default_hourly_rate"
                    type="number"
                    min="0"
                    step="0.01"
                    className="h-11"
                    placeholder="e.g. 3000"
                    {...form.register('default_hourly_rate')}
                  />
                  {form.formState.errors.default_hourly_rate ? (
                    <p className="mt-1 text-xs text-deep-burgundy">{form.formState.errors.default_hourly_rate.message}</p>
                  ) : null}
                </div>
                <div>
                  <Label htmlFor="billing_currency">Billing currency</Label>
                  <select
                    id="billing_currency"
                    className="h-11 w-full rounded-md border border-border bg-surface px-3 text-sm"
                    value={form.watch('billing_currency') || ''}
                    onChange={(e) =>
                      form.setValue(
                        'billing_currency',
                        e.target.value === 'PHP' || e.target.value === 'USD' ? e.target.value : undefined,
                      )
                    }
                  >
                    <option value="">Firm default</option>
                    <option value="PHP">PHP — Philippine peso</option>
                    <option value="USD">USD — US dollar</option>
                  </select>
                </div>
              </div>
            </ModalSection>
          ) : null}

          <ModalSection title="Contact persons">
            <p className="mb-3 text-xs text-muted">
              Optional extra people at this {kind === 'organization' ? 'organization' : 'client'} (e.g. finance).
              Their email is saved on <span className="font-medium text-midnight-navy">this same contact record</span> — the
              one linked to the matter. If the main Email above is empty, we copy the first billing person&apos;s email there
              when you save.
            </p>
            <div className="space-y-3">
              {personsArray.fields.map((field, index) => {
                const err = form.formState.errors.persons?.[index]
                return (
                  <div key={field.id} className="rounded-xl border border-border bg-warm-ivory/30 p-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <Label htmlFor={`person_name_${index}`} className="flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-muted" aria-hidden />
                          Full name
                        </Label>
                        <Input
                          id={`person_name_${index}`}
                          className="h-10"
                          placeholder="e.g. Maria Santos"
                          {...form.register(`persons.${index}.full_name` as const)}
                        />
                        {err?.full_name ? (
                          <p className="mt-1 text-xs text-deep-burgundy">{err.full_name.message}</p>
                        ) : null}
                      </div>
                      <div>
                        <Label htmlFor={`person_title_${index}`}>Role / job title</Label>
                        <Input
                          id={`person_title_${index}`}
                          className="h-10"
                          placeholder="e.g. Finance Manager"
                          {...form.register(`persons.${index}.job_title` as const)}
                        />
                      </div>
                      <div>
                        <Label htmlFor={`person_email_${index}`} className="flex items-center gap-1.5">
                          <Mail className="h-3.5 w-3.5 text-muted" aria-hidden />
                          Email
                        </Label>
                        <Input
                          id={`person_email_${index}`}
                          type="email"
                          className="h-10"
                          placeholder="name@example.com"
                          {...form.register(`persons.${index}.email` as const)}
                        />
                        {err?.email ? <p className="mt-1 text-xs text-deep-burgundy">{err.email.message}</p> : null}
                      </div>
                      <div>
                        <Label htmlFor={`person_phone_${index}`} className="flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 text-muted" aria-hidden />
                          Phone
                        </Label>
                        <Input
                          id={`person_phone_${index}`}
                          className="h-10"
                          placeholder="+63 9XX XXX XXXX"
                          {...form.register(`persons.${index}.phone` as const)}
                        />
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-midnight-navy">
                        <input
                          type="checkbox"
                          className="size-4 accent-midnight-navy"
                          {...form.register(`persons.${index}.receives_invoices` as const)}
                        />
                        Include in billing emails
                      </label>
                      <Button type="button" size="sm" variant="ghost" onClick={() => personsArray.remove(index)}>
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </Button>
                    </div>
                  </div>
                )
              })}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  personsArray.append({
                    full_name: '',
                    email: '',
                    phone: '',
                    job_title: '',
                    receives_invoices: true,
                  })
                }
              >
                <Plus className="h-4 w-4" /> Add contact person
              </Button>
            </div>
          </ModalSection>

          <ModalSection title="Matter & intake">
            <button
              type="button"
              onClick={() => form.setValue('is_client', !isClient)}
              className={cn(
                'flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-colors',
                isClient
                  ? 'border-muted-gold/50 bg-muted-gold/8'
                  : 'border-border bg-warm-ivory/40 hover:border-border/90',
              )}
            >
              <span
                className={cn(
                  'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border',
                  isClient ? 'border-muted-gold bg-muted-gold text-midnight-navy' : 'border-border bg-surface',
                )}
                aria-hidden
              >
                {isClient ? '✓' : ''}
              </span>
              <div>
                <p className="font-semibold text-midnight-navy">Mark as client</p>
                <p className="mt-0.5 text-xs text-muted">
                  Client contacts appear in intake conversion and matter party pickers by default.
                </p>
              </div>
            </button>
          </ModalSection>
        </form>

        <div className="flex flex-col-reverse gap-2 border-t border-border/70 bg-warm-ivory/40 px-6 py-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            loading={form.formState.isSubmitting}
            onClick={() => onSubmit()}
          >
            {submitLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

function ModalSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6 last:mb-0">
      <h3 className="mb-3 text-[11px] font-bold tracking-[0.14em] text-muted uppercase">{title}</h3>
      {children}
    </section>
  )
}