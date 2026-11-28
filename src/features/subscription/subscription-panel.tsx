import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Armchair, CreditCard, Sparkles } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useFirm } from '@/features/firms/firm-provider'
import { supabase } from '@/lib/supabase'
import type { FirmAccountType, FirmBillingStatus } from '@/types/database'
import { accountTypeLabel, billingStatusLabel } from '@/features/platform/platform-firm-types'
import { SubscriptionBillingPreview } from '@/features/subscription/subscription-billing-preview'

function formatPhpMonthly(amount: number) {
  return `₱${new Intl.NumberFormat('en-PH', { maximumFractionDigits: 0 }).format(amount)}/mo`
}

type SubscriptionPayload = {
  account_type: FirmAccountType
  seat_limit: number
  monthly_amount_php: number
  billing_status: string
  active_member_count: number
}

export function SubscriptionPanel({ firmId }: { firmId: string }) {
  const { hasPermission, firm } = useFirm()
  const canManage = hasPermission('settings.update')
  const [info, setInfo] = useState<string | null>(null)

  const subscriptionQuery = useQuery({
    queryKey: ['firm-subscription', firmId],
    enabled: Boolean(firmId && hasPermission('settings.read')),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_firm_subscription', { p_firm_id: firmId })
      if (error) throw error
      return data as SubscriptionPayload
    },
  })

  const sub = subscriptionQuery.data
  const activeUsers = sub?.active_member_count ?? 0
  const seatLimit = sub?.seat_limit ?? 10
  const seatsAvailable = Math.max(0, seatLimit - activeUsers)
  const isPartner = sub?.account_type === 'partner'

  if (!hasPermission('settings.read')) {
    return <Alert variant="warning">You do not have permission to view subscription settings.</Alert>
  }

  if (subscriptionQuery.error) {
    return <Alert variant="error">{(subscriptionQuery.error as Error).message}</Alert>
  }

  const accountLabel = sub ? accountTypeLabel(sub.account_type) : '—'

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-border/80 bg-surface shadow-sm">
            <CreditCard className="h-5 w-5 text-midnight-navy" aria-hidden />
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-midnight-navy">Subscription</h1>
            <p className="text-sm text-muted">
              {subscriptionQuery.isLoading ? 'Loading…' : `${accountLabel} account`}
            </p>
          </div>
        </div>
        {isPartner ? (
          <span className="subscription-partner-badge">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            Partner
          </span>
        ) : null}
      </header>

      {info ? <Alert variant="info">{info}</Alert> : null}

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
          </dl>
        </CardContent>
      </Card>

      <Card className="border-border/80 shadow-sm">
        <CardContent className="space-y-4 px-5 py-5">
          <h2 className="text-base font-semibold text-midnight-navy">Payment setup</h2>
          <p className="text-sm leading-relaxed text-muted">
            {isPartner
              ? "Set up your payment method now so billing is ready if your partner status changes. You won't be charged while your account has partner status."
              : 'Connect a payment method via Xendit when billing integration is enabled for your account.'}
          </p>
          <Button
            type="button"
            className="h-11 w-full sm:w-auto"
            disabled={!canManage}
            onClick={() =>
              setInfo(
                canManage
                  ? 'Xendit checkout will open here once integration is enabled. Partner accounts are not charged while partner status is active.'
                  : null,
              )
            }
          >
            <CreditCard className="h-4 w-4" />
            Set up payment via Xendit
          </Button>
          {!canManage ? (
            <p className="text-xs text-muted">Requires settings.update permission.</p>
          ) : null}
        </CardContent>
      </Card>

      <Card className="border-border/80 shadow-sm">
        <CardContent className="space-y-4 px-5 py-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-warm-ivory text-muted">
                <Armchair className="h-5 w-5" aria-hidden />
              </span>
              <div>
                <h2 className="text-base font-semibold text-midnight-navy">Seat Allocation</h2>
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
              disabled={!canManage}
              onClick={() =>
                setInfo('Seat changes are managed by CounselOne support until self-service billing is enabled.')
              }
            >
              Update Seats
            </Button>
          </div>
          <hr className="border-0 border-t border-border/80" />
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-muted">
              {subscriptionQuery.isLoading ? '—' : `${seatLimit} seats × tiered pricing`}
            </span>
            <span className="text-lg font-semibold tabular-nums text-midnight-navy">
              {subscriptionQuery.isLoading || !sub ? '—' : formatPhpMonthly(Number(sub.monthly_amount_php))}
            </span>
          </div>
        </CardContent>
      </Card>

      <SubscriptionBillingPreview />
    </div>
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