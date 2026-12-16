import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Building2,
  Clock,
  Coins,
  CreditCard,
  ExternalLink,
  Globe2,
  Hash,
  Scale,
  Shield,
  Users,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { useFirm } from '@/features/firms/firm-provider'
import { supabase } from '@/lib/supabase'
import { cn, formatDateTime } from '@/lib/utils'

import { CalendarIntegrationsSection } from '@/features/settings/calendar-integrations-section'
import { PlanFeatureGate } from '@/features/subscription/plan-feature-gate'
import { FirmBrandPalettePicker } from '@/features/settings/firm-brand-palette-picker'
import { FirmLogoUploadField } from '@/features/settings/firm-logo-upload-field'
import { CurrencySelect } from '@/components/ui/currency-select'
import { DEFAULT_BRAND_PALETTE_ID, applyFirmBrandToDocument } from '@/lib/firm-brand-palettes'
import { normalizeCurrencyCode } from '@/lib/currencies'

const TIMEZONES = ['Asia/Manila', 'UTC', 'Asia/Singapore', 'America/New_York', 'Europe/London', 'Australia/Sydney'] as const

const schema = z.object({
  name: z.string().min(2, 'Display name is required'),
  legal_name: z.string().optional(),
  registration_number: z.string().optional(),
  default_currency: z.string().length(3, 'Use a 3-letter ISO code'),
  usd_to_php_display_rate: z.string().optional(),
  timezone: z.string().min(1, 'Timezone is required'),
  logo_url: z.string().url('Enter a valid URL').optional().or(z.literal('')),
  brand_palette_id: z.string().min(1),
})

type FormValues = z.infer<typeof schema>

export function FirmSettingsPanel({ firmId }: { firmId: string }) {
  const { firm, hasPermission } = useFirm()
  const canUpdate = hasPermission('firm.update')
  const queryClient = useQueryClient()
  const [saved, setSaved] = useState(false)

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      legal_name: '',
      registration_number: '',
      default_currency: 'PHP',
      usd_to_php_display_rate: '',
      timezone: 'Asia/Manila',
      logo_url: '',
      brand_palette_id: DEFAULT_BRAND_PALETTE_ID,
    },
  })

  useEffect(() => {
    if (!firm) return
    form.reset({
      name: firm.name,
      legal_name: firm.legal_name ?? '',
      registration_number: firm.registration_number ?? '',
      default_currency: firm.default_currency,
      usd_to_php_display_rate:
        firm.usd_to_php_display_rate != null && firm.usd_to_php_display_rate > 0
          ? String(firm.usd_to_php_display_rate)
          : '',
      timezone: firm.timezone,
      logo_url: firm.logo_url ?? '',
      brand_palette_id: firm.brand_palette_id ?? DEFAULT_BRAND_PALETTE_ID,
    })
  }, [firm, form])

  const palettePreview = form.watch('brand_palette_id')
  useEffect(() => {
    if (!firm) return
    applyFirmBrandToDocument(palettePreview || firm.brand_palette_id)
  }, [firm, palettePreview])

  const workspaceMeta = useMemo(() => {
    if (!firm) return null
    return {
      slug: firm.slug,
      status: firm.status,
      created: firm.created_at,
      updated: firm.updated_at,
      shortId: firm.id.slice(0, 8),
    }
  }, [firm])

  if (!hasPermission('settings.read')) {
    return <Alert variant="warning">You do not have permission to view firm settings.</Alert>
  }

  const onSubmit = form.handleSubmit(async (values) => {
    if (!firm?.id || !canUpdate) return
    setSaved(false)
    const { error } = await supabase
      .from('firms')
      .update({
        name: values.name.trim(),
        legal_name: values.legal_name?.trim() || null,
        registration_number: values.registration_number?.trim() || null,
        default_currency: values.default_currency.toUpperCase(),
        usd_to_php_display_rate: (() => {
          const raw = values.usd_to_php_display_rate?.trim() ?? ''
          if (!raw) return null
          const n = Number(raw)
          if (!Number.isFinite(n) || n <= 0) return null
          return n
        })(),
        timezone: values.timezone.trim(),
        logo_url: values.logo_url?.trim() || null,
        brand_palette_id: values.brand_palette_id,
      })
      .eq('id', firm.id)

    if (error) {
      form.setError('root', { message: error.message })
      return
    }

    const { error: auditError } = await supabase.rpc('log_audit_event', {
      p_firm_id: firm.id,
      p_action: 'firm.updated',
      p_entity_type: 'firm',
      p_entity_id: firm.id,
    })
    if (auditError) {
      form.setError('root', { message: `Saved, but audit logging failed: ${auditError.message}` })
      await queryClient.invalidateQueries({ queryKey: ['firms'] })
      return
    }

    setSaved(true)
    await queryClient.invalidateQueries({ queryKey: ['firms'] })
  })

  return (
    <div className="workspace-full space-y-6">
      <div className="grid gap-4 xl:grid-cols-[1fr_minmax(260px,300px)] xl:items-stretch">
        <div className="team-hero relative overflow-hidden pr-4">
          <div className="pointer-events-none absolute -right-10 top-1/2 z-0 -translate-y-1/2 opacity-[0.08]">
            <Building2 className="h-32 w-32 sm:h-40 sm:w-40" strokeWidth={1} aria-hidden />
          </div>
          <div className="relative z-10 flex flex-col gap-4">
            <div className="min-w-0 max-w-full">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-gold/90">Workspace</p>
              <p className="mt-1 break-words font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                {firm?.name ?? '—'}
              </p>
              <p className="mt-2 flex flex-wrap gap-x-1.5 gap-y-1 text-sm leading-relaxed text-white/75">
                <span>{firm?.default_currency}</span>
                <span aria-hidden>·</span>
                <span className="break-words">{firm?.timezone?.replaceAll('_', ' ')}</span>
                {workspaceMeta ? (
                  <>
                    <span aria-hidden>·</span>
                    <span className="break-all">{workspaceMeta.slug}</span>
                  </>
                ) : null}
              </p>
            </div>
            {workspaceMeta ? (
              <div className="w-fit shrink-0 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 backdrop-blur-sm">
                <p className="text-[10px] font-medium uppercase tracking-wider text-white/60">Status</p>
                <Badge className="mt-1 border-white/20 bg-white/10 capitalize text-[#f4f2ed]">{workspaceMeta.status}</Badge>
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col justify-center gap-3 rounded-[var(--radius-panel)] border border-dashed border-border/90 bg-surface/80 px-4 py-4 lg:max-w-md">
          <p className="text-sm text-midnight-navy">
            Currency and timezone drive invoices, trust accounts, and calendar display for this firm.
          </p>
          {workspaceMeta ? (
            <p className="text-xs text-muted">
              Created {formatDateTime(workspaceMeta.created)}
              {workspaceMeta.updated !== workspaceMeta.created
                ? ` · Last updated ${formatDateTime(workspaceMeta.updated)}`
                : ''}
            </p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_minmax(300px,340px)]">
        <form className="space-y-6" onSubmit={onSubmit}>
          {form.formState.errors.root ? <Alert variant="error">{form.formState.errors.root.message}</Alert> : null}
          {saved ? <Alert variant="success">Firm settings saved successfully.</Alert> : null}

          <section className="ledger-frame overflow-hidden">
            <div className="ledger-frame__bar">
              <span className="font-display text-base font-semibold">Identity & registration</span>
            </div>
            <div className="grid gap-x-5 gap-y-6 p-5 sm:grid-cols-2">
              <FormField label="Display name" hint="Shown in navigation and headers" className="sm:col-span-2">
                <Input id="name" disabled={!canUpdate} {...form.register('name')} />
                {form.formState.errors.name ? <FieldError message={form.formState.errors.name.message} /> : null}
              </FormField>
              <FormField label="Legal entity name" hint="For invoices and formal documents">
                <Input id="legal_name" disabled={!canUpdate} placeholder="Registered company name" {...form.register('legal_name')} />
              </FormField>
              <FormField label="Registration number" hint="SEC, bar roll, or company reg. no.">
                <Input
                  id="registration_number"
                  disabled={!canUpdate}
                  placeholder="Optional"
                  {...form.register('registration_number')}
                />
              </FormField>
            </div>
          </section>

          <section className="ledger-frame overflow-hidden">
            <div className="ledger-frame__bar">
              <span className="font-display text-base font-semibold">Regional defaults</span>
            </div>
            <div className="grid gap-x-5 gap-y-6 p-5 sm:grid-cols-2">
              <FormField label="Default currency" icon={Coins}>
                {canUpdate ? (
                  <CurrencySelect
                    id="default_currency"
                    value={form.watch('default_currency')}
                    onChange={(code) => form.setValue('default_currency', normalizeCurrencyCode(code), { shouldDirty: true })}
                  />
                ) : (
                  <Input disabled value={firm?.default_currency ?? ''} readOnly />
                )}
                {form.formState.errors.default_currency ? (
                  <FieldError message={form.formState.errors.default_currency.message} />
                ) : null}
              </FormField>
              <FormField label="Timezone" icon={Clock}>
                {canUpdate ? (
                  <Select id="timezone" {...form.register('timezone')}>
                    {TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz.replaceAll('_', ' ')}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <Input disabled value={firm?.timezone ?? ''} readOnly />
                )}
              </FormField>
              {normalizeCurrencyCode(form.watch('default_currency')) === 'PHP' ? (
                <FormField
                  label="USD → PHP display rate (fallback)"
                  hint="Billing normally uses live ECB reference rates. Use this only when the rate feed is unavailable."
                  className="sm:col-span-2"
                >
                  <Input
                    id="usd_to_php_display_rate"
                    type="number"
                    min="0.000001"
                    step="0.0001"
                    disabled={!canUpdate}
                    placeholder="e.g. 58.50"
                    {...form.register('usd_to_php_display_rate')}
                  />
                  {form.formState.errors.usd_to_php_display_rate ? (
                    <FieldError message={form.formState.errors.usd_to_php_display_rate.message as string} />
                  ) : null}
                </FormField>
              ) : null}
              <p className="sm:col-span-2 text-xs text-muted">
                New time entries, expenses, and manual cashbook entries default to this code. Existing records keep their stored currency.
              </p>
            </div>
          </section>

          <section className="ledger-frame overflow-hidden">
            <div className="ledger-frame__bar">
              <span className="font-display text-base font-semibold">Branding &amp; colors</span>
            </div>
            <div className="space-y-6 p-5">
              <FirmLogoUploadField
                firmId={firmId}
                logoUrl={form.watch('logo_url') ?? ''}
                cacheBust={firm?.updated_at}
                disabled={!canUpdate}
                onLogoUrlChange={(url) => form.setValue('logo_url', url, { shouldDirty: true, shouldValidate: true })}
              />
              <input type="hidden" {...form.register('logo_url')} />

              <FormField
                label="Workspace color palette"
                hint="Navigation, accents, and backgrounds. Previews live; save to apply for your firm."
              >
                <FirmBrandPalettePicker
                  value={form.watch('brand_palette_id')}
                  disabled={!canUpdate}
                  onChange={(id) => form.setValue('brand_palette_id', id, { shouldDirty: true })}
                />
              </FormField>
            </div>
          </section>

          {canUpdate ? (
            <Button type="submit" className="min-w-[160px]" loading={form.formState.isSubmitting}>
              Save changes
            </Button>
          ) : (
            <Alert variant="info">
              You have read-only access to firm settings. Branding, logo, and colors require the{' '}
              <strong>Managing Partner</strong> or <strong>Firm Administrator</strong> role. Ask someone with{' '}
              <strong>Team Management</strong> access to assign that role, or use Governance if you manage roles.
            </Alert>
          )}
        </form>

        <aside className="min-w-0 space-y-5 xl:sticky xl:top-4 xl:self-start">
          <WorkspaceInfoCard
            firmId={firmId}
            meta={workspaceMeta}
            hasLogo={Boolean(form.watch('logo_url') || firm?.logo_url)}
          />
          <nav className="composer-aside composer-aside--team space-y-2.5">
            <p className="pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-teal">Related</p>
            <SettingsLink to={`/app/${firmId}/settings/profile`} icon={Users} label="Your profile" desc="Personal account" />
            {hasPermission('settings.read') ? (
              <SettingsLink
                to={`/app/${firmId}/settings/subscription`}
                icon={CreditCard}
                label="Subscription & Plan"
                desc="Trial, plan, payments, and SaaS invoices from CounselOne"
              />
            ) : null}
            {hasPermission('billing.read') || hasPermission('settings.read') ? (
              <SettingsLink
                to={`/app/${firmId}/finance/tax?tab=registration`}
                icon={Scale}
                label="Tax ID (TIN) & BIR"
                desc="Official TIN, VAT status, and invoice series for client PDFs"
              />
            ) : null}
            <SettingsLink to={`/app/${firmId}/team`} icon={Users} label="Team" desc="Members & invites" />
            {hasPermission('governance.read') || hasPermission('team.manage') ? (
              <SettingsLink to={`/app/${firmId}/governance`} icon={Shield} label="Governance" desc="Roles & access" />
            ) : null}
            {hasPermission('audit.read') ? (
              <SettingsLink to={`/app/${firmId}/audit`} icon={Scale} label="Audit history" desc="Administrative events" />
            ) : null}
          </nav>
        </aside>
      </div>

      <PlanFeatureGate feature="calendar_external_sync">
        <CalendarIntegrationsSection firmId={firmId} />
      </PlanFeatureGate>
    </div>
  )
}

function FormField({
  label,
  hint,
  icon: Icon,
  className,
  children,
}: {
  label: string
  hint?: string
  icon?: typeof Building2
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn('space-y-2', className)}>
      <Label className="flex items-center gap-1.5 text-xs font-medium text-midnight-navy">
        {Icon ? <Icon className="h-3.5 w-3.5 text-muted" aria-hidden /> : null}
        {label}
      </Label>
      {children}
      {hint ? <p className="text-[11px] leading-relaxed text-muted">{hint}</p> : null}
    </div>
  )
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return <p className="text-xs text-error">{message}</p>
}

function SettingsLink({
  to,
  icon: Icon,
  label,
  desc,
}: {
  to: string
  icon: typeof Building2
  label: string
  desc: string
}) {
  return (
    <Link
      to={to}
      className="flex items-center gap-3 rounded-lg border border-border/70 bg-surface px-3 py-2.5 text-sm transition-colors hover:border-muted-gold/40 hover:bg-warm-ivory/50"
    >
      <Icon className="h-4 w-4 shrink-0 text-slate-teal" />
      <span className="min-w-0 flex-1">
        <span className="font-medium text-midnight-navy">{label}</span>
        <span className="block text-xs text-muted">{desc}</span>
      </span>
      <ExternalLink className="h-3.5 w-3.5 text-muted" aria-hidden />
    </Link>
  )
}

function WorkspaceInfoCard({
  firmId,
  meta,
  hasLogo,
}: {
  firmId: string
  meta: { slug: string; status: string; shortId: string } | null
  hasLogo: boolean
}) {
  if (!meta) return null
  const rows = [
    { icon: Globe2, label: 'URL slug', value: meta.slug },
    { icon: Hash, label: 'Short ID', value: meta.shortId },
    { icon: Building2, label: 'Branding', value: hasLogo ? 'Logo configured' : 'No logo yet' },
  ]
  return (
    <div className="rounded-[var(--radius-panel)] border border-border/80 bg-surface p-5 shadow-(--shadow-card)">
      <p className="text-sm font-semibold text-midnight-navy">Workspace reference</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">Use these when integrating support or migrations.</p>
      <ul className="mt-4 divide-y divide-border/60">
        {rows.map((row) => {
          const Icon = row.icon
          return (
            <li key={row.label} className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 py-3 first:pt-0 last:pb-0">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
              <span className="text-xs font-medium text-muted">{row.label}</span>
              <span className="col-start-2 break-all text-sm font-medium leading-snug text-midnight-navy">{row.value}</span>
            </li>
          )
        })}
      </ul>
      <div className="mt-5 space-y-1.5 border-t border-border/60 pt-4">
        <p className="text-xs font-medium text-muted">Full workspace ID</p>
        <p className="break-all font-mono text-xs leading-relaxed text-midnight-navy">{firmId}</p>
      </div>
    </div>
  )
}