import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { ManualPaymentStatus } from '@/features/manual-payments/manual-payment-types'
import { PAYMENT_STATUS_LABEL } from '@/features/manual-payments/manual-payment-types'

const VARIANT: Partial<Record<ManualPaymentStatus, string>> = {
  pending_verification: 'border-warning/40 bg-warning/10 text-midnight-navy',
  under_review: 'border-warning/40 bg-warning/10',
  info_required: 'border-slate-teal/40 bg-slate-teal/10',
  approved: 'border-success/40 bg-success/10',
  rejected: 'border-error/40 bg-error/10 text-error',
  cancelled: 'border-border bg-warm-ivory/80 text-muted',
  reversed: 'border-border bg-warm-ivory/80 text-muted',
}

export function PaymentStatusBadge({ status }: { status: ManualPaymentStatus }) {
  return (
    <Badge className={cn('capitalize', VARIANT[status] ?? '')}>{PAYMENT_STATUS_LABEL[status]}</Badge>
  )
}