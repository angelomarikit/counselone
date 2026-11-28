import { useState } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  formatMarketingMoney,
  type PricingSelection,
  calculateMarketingPrice,
  MARKETING_PRICING_CATALOG,
} from '@/lib/marketing-pricing'
import {
  getTrialBarPreviewDays,
  setTrialBarPreviewDays,
  type TrialPreviewDays,
} from '@/lib/registration-session'
import { TrialAnnouncementBar, type TrialBarDays } from '@/features/subscription/trial-announcement-bar'

const PREVIEW_SELECTION: PricingSelection = {
  packageId: 'professional',
  seats: 10,
  addonIds: [],
  billing: 'monthly',
  currency: 'PHP',
}

const TRIAL_STATES: { label: string; value: TrialPreviewDays }[] = [
  { label: '15 days remaining', value: 15 },
  { label: '10 days remaining', value: 10 },
  { label: '7 days remaining', value: 7 },
  { label: '3 days remaining', value: 3 },
  { label: '1 day remaining', value: 1 },
  { label: 'Trial expired', value: 0 },
  { label: 'Paid (hide bar)', value: 'paid' },
]

export function SubscriptionBillingPreview() {
  const [previewDays, setPreviewDays] = useState<TrialPreviewDays | null>(() => getTrialBarPreviewDays())
  const breakdown = calculateMarketingPrice(PREVIEW_SELECTION)
  const pkg = MARKETING_PRICING_CATALOG.packages.find((p) => p.id === PREVIEW_SELECTION.packageId)!

  const applyTrial = (value: TrialPreviewDays) => {
    setTrialBarPreviewDays(value)
    setPreviewDays(value)
  }

  const barDays =
    previewDays === null || previewDays === 'paid'
      ? null
      : (Math.max(-1, Math.min(15, previewDays)) as TrialBarDays)

  return (
    <div className="space-y-6 border-t border-border pt-8">
      <Alert variant="info">
        <strong>Phase 1 subscription preview.</strong> Actions below are design-only until Phase 2 connects billing, trials and
        payments.
      </Alert>

      <Card className="overflow-hidden border-border/80">
        <CardContent className="space-y-6 p-0">
          <div className="border-b border-border/70 px-5 py-4">
            <h2 className="text-base font-semibold text-midnight-navy">Subscription &amp; billing (preview)</h2>
            <p className="text-sm text-muted">Trial and plan summary as configured during registration.</p>
          </div>
          <dl className="divide-y divide-border/70 text-sm">
            {[
              ['Current plan', pkg.name],
              ['Subscription status', previewDays === 'paid' ? 'Active (paid)' : previewDays === 0 || previewDays === -1 ? 'Trial expired' : 'Trialing'],
              ['Trial start', '— (Phase 2)'],
              ['Trial end', '— (Phase 2)'],
              ['Remaining trial days', previewDays === 'paid' || previewDays === null ? '—' : String(previewDays)],
              ['Licensed seats', String(PREVIEW_SELECTION.seats)],
              ['Seats in use', '—'],
              ['Billing', 'Monthly'],
              ['Currency', PREVIEW_SELECTION.currency],
              [
                'Est. recurring cost',
                `${formatMarketingMoney(breakdown.monthlyRecurringMinor, PREVIEW_SELECTION.currency)} / mo`,
              ],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 px-5 py-3">
                <dt className="text-muted">{label}</dt>
                <dd className="font-medium text-midnight-navy">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-2 border-t border-border/70 px-5 py-4">
            {['Activate subscription', 'Change plan', 'Manage seats', 'Manage add-ons', 'View billing history'].map((label) => (
              <Button key={label} type="button" variant="ghost" size="sm" disabled title="Available in Phase 2">
                {label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/80">
        <CardContent className="space-y-4 p-5">
          <h3 className="text-sm font-semibold text-midnight-navy">Trial announcement bar preview</h3>
          <p className="text-xs text-muted">Choose a state to preview the bar above your dashboard (session only).</p>
          <div className="flex flex-wrap gap-2">
            {TRIAL_STATES.map((s) => (
              <Button
                key={s.label}
                type="button"
                size="sm"
                variant="ghost"
                className={previewDays === s.value ? 'border-muted-gold bg-muted-gold text-white hover:bg-[#a68850]' : undefined}
                onClick={() => applyTrial(s.value)}
              >
                {s.label}
              </Button>
            ))}
          </div>
          {barDays !== null ? (
            <div className="overflow-hidden rounded-lg border border-border">
              <TrialAnnouncementBar daysRemaining={barDays} canManageBilling />
            </div>
          ) : (
            <p className="text-xs text-muted">Paid subscription preview — no announcement bar shown on the dashboard.</p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}