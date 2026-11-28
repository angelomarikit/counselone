import { Link, useParams } from 'react-router-dom'
import { AlertTriangle, Calendar } from 'lucide-react'
import { cn } from '@/lib/utils'

export type TrialBarDays = 15 | 10 | 7 | 3 | 1 | 0 | -1

export function TrialAnnouncementBar({
  daysRemaining,
  canManageBilling,
  trialEndsAt,
  hoursRemaining,
}: {
  daysRemaining: TrialBarDays
  canManageBilling: boolean
  trialEndsAt?: string
  hoursRemaining?: number
}) {
  const { firmId } = useParams<{ firmId: string }>()
  const expired = daysRemaining <= 0
  const urgent = !expired && daysRemaining <= 3

  const headline = expired
    ? 'Your free trial has ended'
    : urgent
      ? `Your free trial ends in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'}`
      : `You're on a free trial — ${daysRemaining} day${daysRemaining === 1 ? '' : 's'} remaining`

  const endLabel =
    trialEndsAt && !expired
      ? new Date(trialEndsAt).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })
      : null

  const subtext = expired
    ? 'Subscribe to continue using CounselOne.'
    : urgent
      ? endLabel
        ? `Trial ends ${endLabel}${typeof hoursRemaining === 'number' && hoursRemaining < 72 ? ` (${hoursRemaining}h remaining)` : ''}. Activate your subscription to maintain access.`
        : 'Activate your subscription to maintain access to your workspace.'
      : endLabel
        ? `Trial ends on ${endLabel}. Subscribe to continue after your free trial.`
        : 'Subscribe to continue enjoying your CounselOne workspace after your trial.'

  const ctaLabel = expired ? 'Activate subscription' : 'Subscribe now'
  const Icon = urgent || expired ? AlertTriangle : Calendar

  return (
    <div
      className={cn(
        'border-b px-4 py-3 text-warm-ivory lg:px-10',
        expired ? 'border-red-900/40 bg-[#3d1f24]' : urgent ? 'border-amber-900/30 bg-[#1f3344]' : 'border-midnight-navy/80 bg-midnight-navy',
      )}
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3">
          <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', expired ? 'text-red-300' : 'text-muted-gold')} aria-hidden />
          <div>
            <p className="text-sm font-semibold">{headline}</p>
            <p className="mt-0.5 text-xs text-warm-ivory/85 sm:text-sm">{subtext}</p>
          </div>
        </div>
        {canManageBilling && firmId ? (
          <Link
            to={`/app/${firmId}/settings/subscription`}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-muted-gold px-4 py-2.5 text-sm font-medium text-midnight-navy hover:bg-[#c9ab73]"
          >
            {ctaLabel} →
          </Link>
        ) : (
          <p className="text-xs text-warm-ivory/85">Contact your firm administrator to manage subscription.</p>
        )}
      </div>
    </div>
  )
}