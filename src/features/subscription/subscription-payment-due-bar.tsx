import { Link, useParams } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import { formatPhp } from '@/features/platform/platform-billing-types'

export function SubscriptionPaymentDueBar({
  invoiceNumber,
  dueDate,
  amountPhp,
  daysUntilDue,
  canManageBilling,
}: {
  invoiceNumber: string
  dueDate: string
  amountPhp: number
  daysUntilDue: number
  canManageBilling: boolean
}) {
  const { firmId } = useParams<{ firmId: string }>()
  const dueLabel = new Date(dueDate).toLocaleDateString('en-PH', { dateStyle: 'medium' })

  return (
    <div
      className="border-b border-amber-900/30 bg-[#2a2838] px-4 py-3 text-warm-ivory lg:px-10"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-muted-gold" aria-hidden />
          <div>
            <p className="text-sm font-semibold">
              Subscription payment due in {daysUntilDue} day{daysUntilDue === 1 ? '' : 's'}
            </p>
            <p className="mt-0.5 text-xs text-warm-ivory/85 sm:text-sm">
              Invoice {invoiceNumber} — {formatPhp(amountPhp)} due {dueLabel}.
            </p>
          </div>
        </div>
        {canManageBilling && firmId ? (
          <Link
            to={`/app/${firmId}/settings/subscription`}
            className="inline-flex shrink-0 items-center justify-center rounded-lg bg-muted-gold px-4 py-2.5 text-sm font-medium text-midnight-navy hover:bg-[#c9ab73]"
          >
            Pay subscription →
          </Link>
        ) : (
          <p className="text-xs text-warm-ivory/85">Contact your firm administrator for subscription billing.</p>
        )}
      </div>
    </div>
  )
}