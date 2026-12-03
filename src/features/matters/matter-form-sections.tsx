import { Gavel, Scale } from 'lucide-react'
import type { UseFormRegister, FieldErrors, UseFormSetValue, UseFormWatch } from 'react-hook-form'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { matterStatuses, type MatterFormValues } from '@/lib/validations/matter'
import type { MatterCategory, MatterClientRole } from '@/types/database'
import { cn } from '@/lib/utils'
import { MATTER_CASE_TYPES, MATTER_COURT_TYPES } from '@/features/matters/matter-field-options'

export function MatterFormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 border-b border-border/70 pb-6 last:border-0">
      <h3 className="text-[11px] font-bold tracking-[0.14em] text-muted uppercase">{title}</h3>
      {children}
    </section>
  )
}

export function MatterTypePicker({
  value,
  onChange,
}: {
  value: MatterCategory
  onChange: (v: MatterCategory) => void
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {(
        [
          {
            value: 'litigation' as const,
            title: 'Litigation',
            desc: 'Court case, hearing, or judicial proceeding',
            icon: Gavel,
          },
          {
            value: 'non_litigation' as const,
            title: 'Non-litigation',
            desc: 'Corporate, transactional, or advisory work',
            icon: Scale,
          },
        ] as const
      ).map((opt) => {
        const Icon = opt.icon
        const selected = value === opt.value
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              'rounded-xl border p-4 text-left transition-colors',
              selected ? 'border-slate-teal bg-slate-teal/5 shadow-sm' : 'border-border hover:border-slate-teal/40',
            )}
          >
            <Icon className={cn('mb-2 h-5 w-5', selected ? 'text-slate-teal' : 'text-muted')} />
            <p className="font-semibold text-midnight-navy">{opt.title}</p>
            <p className="mt-1 text-xs text-muted">{opt.desc}</p>
          </button>
        )
      })}
    </div>
  )
}

export function MatterBillingCurrencyField({
  register,
}: {
  register: UseFormRegister<MatterFormValues>
}) {
  return (
    <div>
      <Label htmlFor="billing_currency">Billing currency</Label>
      <Select id="billing_currency" className="mt-1" {...register('billing_currency')}>
        <option value="">Firm default</option>
        <option value="PHP">PHP</option>
        <option value="USD">USD</option>
      </Select>
      <p className="mt-1 text-xs text-muted">Used for manual invoices when not overridden at issue time.</p>
    </div>
  )
}

export function MatterInformationFields({
  register,
  errors,
  matterNumberHint,
  showStatus = true,
}: {
  register: UseFormRegister<MatterFormValues>
  errors: FieldErrors<MatterFormValues>
  matterNumberHint?: string
  showStatus?: boolean
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="md:col-span-2">
        <Label htmlFor="matter-name">Matter name</Label>
        <Input
          id="matter-name"
          className="h-11"
          placeholder="Short firm-facing name"
          {...register('title')}
        />
        {errors.title ? <p className="mt-1 text-xs text-deep-burgundy">{errors.title.message}</p> : null}
      </div>
      {matterNumberHint ? (
        <div className="md:col-span-2">
          <Label>Matter number</Label>
          <p className="mt-1 text-sm text-muted">{matterNumberHint}</p>
        </div>
      ) : null}
      {showStatus ? (
        <div>
          <Label htmlFor="mstatus">Status</Label>
          <Select id="mstatus" {...register('status')}>
            {matterStatuses.map((s) => (
              <option key={s} value={s}>
                {s === 'on_hold' ? 'On hold' : s.charAt(0).toUpperCase() + s.slice(1)}
              </option>
            ))}
          </Select>
        </div>
      ) : null}
    </div>
  )
}

export function MatterCaseDetailsFields({
  register,
  errors,
  watch,
  setValue,
}: {
  register: UseFormRegister<MatterFormValues>
  errors: FieldErrors<MatterFormValues>
  watch: UseFormWatch<MatterFormValues>
  setValue: UseFormSetValue<MatterFormValues>
}) {
  const clientRole = watch('client_role')

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <Label htmlFor="case-title">Case title</Label>
          <Input
            id="case-title"
            placeholder="e.g. Juan Dela Cruz v. Maria Santos"
            {...register('case_title')}
          />
          {errors.case_title ? (
            <p className="mt-1 text-xs text-deep-burgundy">{errors.case_title.message}</p>
          ) : null}
        </div>
        <div>
          <Label htmlFor="docket">Docket / case number</Label>
          <Input id="docket" placeholder="Civil Case No. 12345" {...register('docket_number')} />
        </div>
        <div>
          <Label htmlFor="case-type">Case type</Label>
          <Select id="case-type" {...register('case_type')}>
            {MATTER_CASE_TYPES.map((o) => (
              <option key={o.value || 'empty'} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="court-type">Court type</Label>
          <Select id="court-type" {...register('court_type')}>
            {MATTER_COURT_TYPES.map((o) => (
              <option key={o.value || 'empty'} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="court-branch">Court branch</Label>
          <Input id="court-branch" placeholder="Branch 12" {...register('court_branch')} />
        </div>
        <div>
          <Label htmlFor="court-city">City / municipality</Label>
          <Input id="court-city" placeholder="Manila" {...register('court_city')} />
        </div>
        <div>
          <Label htmlFor="court-province">Province</Label>
          <Input id="court-province" placeholder="Metro Manila" {...register('court_province')} />
        </div>
        <div className="md:col-span-2">
          <Label htmlFor="court-full">Court or tribunal (full)</Label>
          <Input
            id="court-full"
            placeholder="Regional Trial Court, Branch 12, Manila"
            {...register('court_name')}
          />
        </div>
        <div>
          <Label htmlFor="jurisdiction">Jurisdiction</Label>
          <Input id="jurisdiction" {...register('jurisdiction')} />
        </div>
      </div>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Label className="mb-0">Our client&apos;s role in this case</Label>
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              { value: 'unknown' as const, label: 'Not yet known' },
              { value: 'respondent' as const, label: 'Respondent / defendant' },
              { value: 'petitioner' as const, label: 'Petitioner / plaintiff' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setValue('client_role', opt.value as MatterClientRole)}
              className={cn(
                'rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                clientRole === opt.value
                  ? 'border-slate-teal bg-slate-teal/10 text-slate-teal'
                  : 'border-border text-midnight-navy hover:border-slate-teal/40',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}