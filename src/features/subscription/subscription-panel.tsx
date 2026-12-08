import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Armchair, CreditCard, Sparkles } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useFirm } from '@/features/firms/firm-provider'
import { supabase } from '@/lib/supabase'
import type { FirmAccountType, FirmBillingStatus } from '@/types/database'
import { accountTypeLabel, billingStatusLabel } from '@/features/platform/platform-firm-types'
import { formatPhp } from '@/features/platform/platform-billing-types'
import { MANUAL_PAYMENT_PHASE1_NOTICE } from '@/features/manual-payments/payment-method-session'
import { LAUNCH_CONFIG } from '@/config/launch'
import { SubscriptionBillingPreview } from '@/features/subscription/subscription-billing-preview'
import {
  getMarketingPackage,
  isMarketingPilotActive,
  MARKETING_PILOT_LAUNCH,
  MARKETING_PRICING_CATALOG,
} from '@/lib/marketing-pricing'
import { normalizeSubscriptionPlan, parseSelectedAddons } from '@/lib/plan-entitlements'
import { summarizeFirmSubscriptionPricing } from '@/lib/subscription-pricing-display'
import { usePlatformCheckoutOptions } from '@/features/subscription/use-platform-checkout-options'

type SubscriptionPayload = {
  account_type: FirmAccountType
  seat_limit: number
  monthly_amount_php: number
  billing_status: string
  active_member_count: number
  is_trialing?: boolean
  trial_days_remaining?: number | null
  trial_expired?: boolean
  trial_ends_at?: string | null
  subscription_plan?: string | null
  selected_addons?: unknown
  billing_interval?: string | null
  pending_payment_reference?: string | null
  subscription_period_ends_at?: string | null
}

export function SubscriptionPanel({ firmId }: { firmId: string }) {
  const { hasPermission, firm } = useFirm()
  const canManage = hasPermission('settings.update')
  const [info, setInfo] = useState<string | null>(null)

  const checkoutOptionsQuery = usePlatformCheckoutOptions()
  const xenditEnabled = checkoutOptionsQuery.data?.xendit_checkout_enabled === true

  const subscriptionQuery = useQuery({
    queryKey: ['firm-subscription', firmId],
    enabled: Boolean(firmId && hasPermission('settings.read')),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_firm_subscription', { p_firm_id: firmId })
      if (error) throw error
      return data as SubscriptionPayload
    },
  })

  const saasInvoicesQuery = useQuery({
    queryKey: ['firm-saas-invoices', firmId],
    enabled: Boolean(firmId && hasPermission('settings.read')),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_firm_saas_invoices', { p_firm_id: firmId, p_limit: 25 })
      if (error) throw error
      return data ?? []
    },
  })

  const sub = subscriptionQuery.data
  const pendingRef = sub?.pending_payment_reference
  const planName =
    sub?.subscription_plan &&
    getMarketingPackage(sub.subscription_plan).name
  const addonLabels = sub
    ? parseSelectedAddons(sub.selected_addons)
        .map((id) => MARKETING_PRICING_CATALOG.addons.find((a) => a.id === id)?.name ?? id)
        .join(', ')
    : ''
  const activeUsers = sub?.active_member_count ?? 0
  const seatLimit = sub?.seat_limit ?? 1
  const seatsAvailable = Math.max(0, seatLimit - activeUsers)
  const isPartner = sub?.account_type === 'partner'
  const pricingSummary = useMemo(
    () => (sub && !isPartner ? summarizeFirmSubscriptionPricing(sub) : null),
    [isPartner, sub],
  )
  const planPackage = sub ? getMarketingPackage(sub.subscription_plan) : null
  const checkoutPlan = normalizeSubscriptionPlan(sub?.subscription_plan)

  if (!hasPermission('settings.read')) {
    return <Alert variant="warning">You do not have permission to view subscription settings.</Alert>
  }

  if (subscriptionQuery.error) {
    return <Alert variant="error">{(subscriptionQuery.error as Error).message}</Alert>
  }

  const accountLabel = sub ? accountTypeLabel(sub.account_type) : '—'

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <p className="text-sm text-muted">
          {subscriptionQuery.isLoading ? 'Loading account…' : `${accountLabel} account · CounselOne subscription billing`}
        </p>
        {isPartner ? (
          <span className="subscription-partner-badge">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            Partner
          </span>
        ) : null}
      </div>

      <Alert variant="info">{MANUAL_PAYMENT_PHASE1_NOTICE}</Alert>
      {info ? <Alert variant="info">{info}</Alert> : null}
      {pendingRef ? (
        <Alert variant="warning">
          Payment <strong>{pendingRef}</strong> is awaiting verification.{' '}
          <Link
            to={`/app/${firmId}/settings/subscription/payment/${encodeURIComponent(pendingRef)}`}
            className="font-medium text-slate-teal underline"
          >
            View status
          </Link>
        </Alert>
      ) : null}

      {isPartner ? (
        <div className="subscription-partner-banner">
          <div className="flex gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
              <Sparkles className="h-6 w-6 text-white" aria-hidden />
            </span>
            <div className="min-w-0 space-y-1">
              <p className="text-lg font-semibold text-white">Partner Account</p>
              <p className="text-sm font-medium text-white/90">Full platform access — no subscription required</p>
              <p className="pt-1 text-sm leading-relaxed text-white/80">
                Your firm has partner status with CounselOne{firm?.name ? ` (${firm.name})` : ''}. All features are
                unlocked for your team. No billing or payment is required while partner status is active.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <Card className="overflow-hidden border-border/80 shadow-sm">
        <CardContent className="p-0">
          <h2 className="border-b border-border/70 px-5 py-4 text-base font-semibold text-midnight-navy">Account details</h2>
          <dl className="divide-y divide-border/70 text-sm">
            <DetailRow label="Account type" value={subscriptionQuery.isLoading ? '—' : accountLabel} />
            <DetailRow
              label="Active users"
              value={subscriptionQuery.isLoading ? '—' : String(activeUsers)}
            />
            <DetailRow
              label="Billing status"
              value={
                subscriptionQuery.isLoading || !sub
                  ? '—'
                  : isPartner
                    ? `${accountLabel} (no billing)`
                    : billingStatusLabel(sub.billing_status as FirmBillingStatus)
              }
            />
            <DetailRow
              label="Free trial"
              value={
                subscriptionQuery.isLoading || !sub
                  ? '—'
                  : sub.is_trialing && typeof sub.trial_days_remaining === 'number'
                    ? `${sub.trial_days_remaining} day${sub.trial_days_remaining === 1 ? '' : 's'} remaining`
                    : sub.trial_expired
                      ? 'Trial ended'
                      : 'Not on trial'
              }
            />
            <DetailRow
              label="Plan"
              value={
                subscriptionQuery.isLoading || !sub
                  ? '—'
                  : isPartner
                    ? 'Partner (all modules)'
                    : [
                        planName ?? sub.subscription_plan ?? accountLabel,
                        sub.billing_interval === 'annual' ? 'Annual billing' : 'Monthly billing',
                        isMarketingPilotActive() && sub.billing_interval !== 'annual'
                          ? MARKETING_PILOT_LAUNCH.badge
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')
              }
            />
            <DetailRow
              label="Add-ons"
              value={
                subscriptionQuery.isLoading || !sub
                  ? '—'
                  : addonLabels || 'None — optional storage, migration, or custom integrations at checkout'
              }
            />
            <DetailRow
              label="Pending payment"
              value={pendingRef ? `${pendingRef} (awaiting verification)` : 'None'}
            />
            <DetailRow
              label="Next renewal"
              value={
                subscriptionQuery.isLoading || !sub
                  ? '—'
                  : sub.trial_ends_at && sub.is_trialing
                    ? new Date(sub.trial_ends_at).toLocaleDateString('en-PH', { dateStyle: 'medium' })
                    : 'Set when billing is active'
              }
            />
          </dl>
        </CardContent>
      </Card>

      <Card className="border-border/80 shadow-sm">
        <CardContent className="space-y-4 px-5 py-5">
          <h2 className="text-base font-semibold text-midnight-navy">Plan & payments</h2>
          <p className="text-sm text-muted">
            Pay for your CounselOne plan by bank transfer, GCash, or other methods configured by the platform. Upload proof
            after payment; your subscription activates once payment is verified.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/app/${firmId}/settings/subscription/checkout`}
              className={`inline-flex h-10 items-center rounded-lg border px-4 text-sm font-medium ${
                canManage && !isPartner
                  ? 'border-midnight-navy bg-midnight-navy text-white'
                  : 'pointer-events-none border-border opacity-50'
              }`}
            >
              Make a payment using transfer
            </Link>
            <Link
              to={`/app/${firmId}/settings/subscription/checkout?plan=${checkoutPlan}`}
              className="inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium text-midnight-navy hover:bg-warm-ivory"
            >
              View plans & pricing
            </Link>
            <Button type="button" variant="ghost" disabled title="Payment history — Phase 2 backend">
              Payment history
            </Button>
          </div>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="min-w-full text-sm">
              <thead className="bg-warm-ivory/60 text-left text-xs uppercase text-muted">
                <tr>
                  <th className="px-3 py-2">Invoice</th>
                  <th className="px-3 py-2">Period</th>
                  <th className="px-3 py-2">Due</th>
                  <th className="px-3 py-2">Amount</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(saasInvoicesQuery.data ?? []).map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-3 py-2 font-mono text-xs">{inv.invoice_number}</td>
                    <td className="px-3 py-2">{inv.period_label ?? '—'}</td>
                    <td className="px-3 py-2">{inv.due_date}</td>
                    <td className="px-3 py-2 tabular-nums">{formatPhp(Number(inv.amount_php))}</td>
                    <td className="px-3 py-2 capitalize text-muted">{inv.status}</td>
                  </tr>
                ))}
                {!saasInvoicesQuery.data?.length && !saasInvoicesQuery.isLoading ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-4 text-muted">
                      No CounselOne subscription invoices yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {xenditEnabled ? (
        <Card className="border-border/80 shadow-sm">
          <CardContent className="space-y-4 px-5 py-5">
            <h2 className="text-base font-semibold text-midnight-navy">Payment setup</h2>
            <p className="text-sm leading-relaxed text-muted">
              {isPartner
                ? "Save a card or e-wallet for when partner status ends. You won't be charged while partner status is active."
                : 'Connect a card or e-wallet via Xendit for automatic subscription payments.'}
            </p>
            <Button
              type="button"
              className="h-11 w-full sm:w-auto"
              disabled={!canManage}
              onClick={() =>
                setInfo(
                  canManage
                    ? 'Xendit checkout will open here. You can still pay by transfer using the button above.'
                    : null,
                )
              }
            >
              <CreditCard className="h-4 w-4" />
              Set up payment via Xendit
            </Button>
            {!canManage ? <p className="text-xs text-muted">Requires settings.update permission.</p> : null}
          </CardContent>
        </Card>
      ) : (
        <Alert variant="info">
          Card and e-wallet payments (Xendit) are not enabled yet. Use <strong>Make a payment using transfer</strong> above.
        </Alert>
      )}

      {!isPartner && planPackage ? (
        <Card className="border-border/80 shadow-sm">
          <CardContent className="space-y-3 px-5 py-5">
            <h2 className="text-base font-semibold text-midnight-navy">What&apos;s included on {planPackage.name}</h2>
            <p className="text-sm text-muted">{planPackage.description}</p>
            <ul className="grid gap-1.5 text-sm text-midnight-navy sm:grid-cols-2">
              {planPackage.highlights.map((line) => (
                <li key={line} className="flex gap-2">
                  <span className="text-muted-gold" aria-hidden>
                    •
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            {checkoutPlan === 'professional' ? (
              <p className="text-xs text-muted">
                Need practice groups, governance, or advanced financial reports?{' '}
                <Link
                  to={`/app/${firmId}/settings/subscription/checkout?plan=enterprise`}
                  className="font-medium text-slate-teal underline"
                >
                  Compare Enterprise
                </Link>
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <Card className="border-border/80 shadow-sm">
        <CardContent className="space-y-4 px-5 py-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-warm-ivory text-muted">
                <Armchair className="h-5 w-5" aria-hidden />
              </span>
              <div>
                <h2 className="text-base font-semibold text-midnight-navy">Seats & subscription total</h2>
                <p className="mt-0.5 text-sm text-muted">
                  {subscriptionQuery.isLoading
                    ? 'Loading team…'
                    : `${activeUsers} active user${activeUsers === 1 ? '' : 's'} · ${seatsAvailable} seat${seatsAvailable === 1 ? '' : 's'} available`}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-slate-teal"
              disabled={!canManage || isPartner}
              onClick={() =>
                setInfo('Seat changes are managed by CounselOne support until self-service billing is enabled.')
              }
            >
              Update Seats
            </Button>
          </div>
          <hr className="border-0 border-t border-border/80" />
          {isPartner ? (
            <p className="text-sm text-muted">Partner firms are not billed per seat.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="text-muted">
                  {subscriptionQuery.isLoading || !pricingSummary ? '—' : pricingSummary.seatSummary}
                </span>
                <span className="text-lg font-semibold tabular-nums text-midnight-navy">
                  {subscriptionQuery.isLoading || !pricingSummary ? '—' : pricingSummary.recurringLabel}
                </span>
              </div>
              {pricingSummary?.recurringDetail ? (
                <p className="text-xs leading-relaxed text-muted">{pricingSummary.recurringDetail}</p>
              ) : null}
              {pricingSummary?.pilotNote ? (
                <p className="text-xs leading-relaxed text-muted">{pricingSummary.pilotNote}</p>
              ) : null}
              {pricingSummary && pricingSummary.breakdown.lines.length > 1 ? (
                <ul className="space-y-1 border-t border-border/60 pt-3 text-xs text-muted">
                  {pricingSummary.breakdown.lines.map((line) => (
                    <li key={line.label} className="flex justify-between gap-3">
                      <span>{line.label}</span>
                      <span className="shrink-0 tabular-nums text-midnight-navy">
                        {line.display ?? formatPhpLine(line.amountMinor)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      {LAUNCH_CONFIG.hideDevSubscriptionPreview ? null : <SubscriptionBillingPreview />}
    </div>
  )
}

function formatPhpLine(minor: number) {
  return new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 }).format(
    minor / 100,
  )
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3.5">
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium text-midnight-navy">{value}</dd>
    </div>
  )
}