import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { X } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  type PricingBreakdown,
  type PricingSelection,
  MARKETING_PRICING_NOTICE,
  formatMarketingMoney,
} from '@/lib/marketing-pricing'
import { MARKETING_TRIAL_CTA_LABEL } from '@/features/marketing/data/marketing-content'
import { MARKETING_PRICING_CATALOG } from '@/lib/marketing-pricing'

const demoSchema = z.object({
  fullName: z.string().min(2, 'Enter your name'),
  email: z.string().email('Enter a work email'),
  firmName: z.string().min(2, 'Enter your firm name'),
  phone: z.string().min(7, 'Enter a contact number'),
  teamSize: z.string().min(1, 'Estimate team size'),
  contactMethod: z.enum(['email', 'phone']),
  message: z.string().optional(),
})

type DemoValues = z.infer<typeof demoSchema>

const quoteSchema = demoSchema.extend({
  additional: z.string().optional(),
})

function ModalShell({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: React.ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-midnight-navy/50 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal
        aria-labelledby="lead-modal-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-surface shadow-(--shadow-elevated)"
      >
        <div className="flex items-start justify-between border-b border-border px-5 py-4">
          <h2 id="lead-modal-title" className="font-display text-xl font-semibold text-midnight-navy">
            {title}
          </h2>
          <button type="button" className="rounded-md p-1 text-muted hover:bg-warm-ivory" onClick={onClose} aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-5 py-5">{children}</div>
      </div>
    </div>
  )
}

export function DemoRequestModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const form = useForm<DemoValues>({
    resolver: zodResolver(demoSchema),
    defaultValues: { contactMethod: 'email' },
  })

  const onSubmit = form.handleSubmit(() => {
    form.setError('root', {
      message:
        'Lead capture will be enabled in the next release. For now, email legal@duecounsel.ph to schedule a demonstration.',
    })
  })

  return (
    <ModalShell open={open} title={MARKETING_TRIAL_CTA_LABEL} onClose={onClose}>
      <p className="mb-4 text-sm text-slate-teal">
        Tell us about your firm. A member of our team will follow up to schedule a product walkthrough.
      </p>
      <form className="space-y-3" onSubmit={onSubmit}>
        {form.formState.errors.root ? <Alert variant="info">{form.formState.errors.root.message}</Alert> : null}
        <Field label="Full name" error={form.formState.errors.fullName?.message}>
          <Input {...form.register('fullName')} />
        </Field>
        <Field label="Work email" error={form.formState.errors.email?.message}>
          <Input type="email" {...form.register('email')} />
        </Field>
        <Field label="Firm name" error={form.formState.errors.firmName?.message}>
          <Input {...form.register('firmName')} />
        </Field>
        <Field label="Contact number" error={form.formState.errors.phone?.message}>
          <Input {...form.register('phone')} />
        </Field>
        <Field label="Lawyers / staff (approx.)" error={form.formState.errors.teamSize?.message}>
          <Input {...form.register('teamSize')} placeholder="e.g. 12" />
        </Field>
        <Field label="Preferred contact" error={form.formState.errors.contactMethod?.message}>
          <select
            className="h-10 w-full rounded-md border border-border bg-surface px-3 text-sm"
            {...form.register('contactMethod')}
          >
            <option value="email">Email</option>
            <option value="phone">Phone</option>
          </select>
        </Field>
        <Field label="Message (optional)" error={form.formState.errors.message?.message}>
          <textarea
            className="min-h-[88px] w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
            {...form.register('message')}
          />
        </Field>
        <p className="text-[11px] text-muted">
          By submitting, you agree to our <a href="/privacy" className="text-slate-teal underline">Privacy Policy</a>.
        </p>
        <Button type="submit" className="w-full border-muted-gold bg-muted-gold hover:bg-[#a68850]">
          Submit request
        </Button>
      </form>
    </ModalShell>
  )
}

export function QuoteRequestModal({
  open,
  onClose,
  selection,
  breakdown,
}: {
  open: boolean
  onClose: () => void
  selection: PricingSelection
  breakdown: PricingBreakdown
}) {
  const form = useForm<z.infer<typeof quoteSchema>>({
    resolver: zodResolver(quoteSchema),
    defaultValues: { contactMethod: 'email' },
  })

  const pkg = MARKETING_PRICING_CATALOG.packages.find((p) => p.id === selection.packageId)

  const onSubmit = form.handleSubmit(() => {
    form.setError('root', {
      message:
        'Quotation requests will be saved in the next release. Email legal@duecounsel.ph with your configuration for a formal quote.',
    })
  })

  return (
    <ModalShell open={open} title="Request This Plan" onClose={onClose}>
      <Alert variant="warning" className="mb-4 text-xs">
        {MARKETING_PRICING_NOTICE}
      </Alert>
      <div className="mb-4 rounded-lg bg-warm-ivory/80 p-3 text-xs text-slate-teal">
        <p className="font-medium text-midnight-navy">Selected configuration</p>
        <ul className="mt-2 space-y-1">
          <li>
            Package: {pkg?.name} · {selection.seats} seats · {selection.billing} · {selection.currency}
          </li>
          <li>
            Estimated first period: {formatMarketingMoney(breakdown.firstPeriodMinor, selection.currency)}
          </li>
        </ul>
      </div>
      <form className="space-y-3" onSubmit={onSubmit}>
        {form.formState.errors.root ? <Alert variant="info">{form.formState.errors.root.message}</Alert> : null}
        <Field label="Full name" error={form.formState.errors.fullName?.message}>
          <Input {...form.register('fullName')} />
        </Field>
        <Field label="Work email" error={form.formState.errors.email?.message}>
          <Input type="email" {...form.register('email')} />
        </Field>
        <Field label="Firm name" error={form.formState.errors.firmName?.message}>
          <Input {...form.register('firmName')} />
        </Field>
        <Field label="Contact number" error={form.formState.errors.phone?.message}>
          <Input {...form.register('phone')} />
        </Field>
        <Field label="Additional notes" error={form.formState.errors.additional?.message}>
          <textarea
            className="min-h-[72px] w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
            {...form.register('additional')}
          />
        </Field>
        <Button type="submit" className="w-full border-muted-gold bg-muted-gold hover:bg-[#a68850]">
          Submit quotation request
        </Button>
      </form>
    </ModalShell>
  )
}

function Field({
  label,
  error,
  children,
}: {
  label: string
  error?: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-midnight-navy">{label}</Label>
      {children}
      {error ? <p className="text-xs text-error">{error}</p> : null}
    </div>
  )
}
