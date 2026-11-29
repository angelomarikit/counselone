import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Alert } from '@/components/ui/alert'
import { Card, CardContent } from '@/components/ui/card'
import { PaymentStatusBadge } from '@/features/manual-payments/components/payment-status-badge'
import { fetchFirmPaymentSubmission } from '@/features/manual-payments/manual-payment-api'
import { mapFirmSubmissionRow } from '@/features/manual-payments/manual-payment-mappers'
import { loadPaymentSubmissions, MANUAL_PAYMENT_PHASE1_NOTICE } from '@/features/manual-payments/payment-method-session'
import { formatMarketingMoney } from '@/lib/marketing-pricing'

export function PaymentStatusPanel() {
  const { firmId, paymentRef } = useParams<{ firmId: string; paymentRef?: string }>()
  const ref = decodeURIComponent(paymentRef ?? '')

  const query = useQuery({
    queryKey: ['firm-payment-submission', firmId, ref],
    enabled: Boolean(firmId && ref),
    queryFn: async () => {
      const data = await fetchFirmPaymentSubmission(firmId!, ref)
      return mapFirmSubmissionRow(data as Record<string, unknown>)
    },
    retry: false,
  })

  const local = loadPaymentSubmissions().find((r) => r.reference === ref)
  const row = query.data ?? local

  if (!firmId || !paymentRef) return null

  if (query.isLoading && !local) {
    return <Alert variant="info">Loading payment status…</Alert>
  }

  if (!row) {
    return (
      <Alert variant="warning">
        Payment reference not found. Check the reference or return to subscription settings.
      </Alert>
    )
  }

  if (query.error && local) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <Alert variant="warning">Showing saved browser preview — live status could not be loaded.</Alert>
        <StatusCard firmId={firmId} row={local} />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <StatusCard firmId={firmId} row={row} />
    </div>
  )
}

function StatusCard({
  firmId,
  row,
}: {
  firmId: string
  row: import('@/features/manual-payments/manual-payment-types').ManualPaymentSubmission
}) {
  return (
    <>
      <Alert variant="info">{MANUAL_PAYMENT_PHASE1_NOTICE}</Alert>
      <Card>
        <CardContent className="space-y-4 p-6">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase text-muted">Payment submission</p>
              <h1 className="text-xl font-semibold text-midnight-navy">{row.reference}</h1>
            </div>
            <PaymentStatusBadge status={row.status} />
          </header>

          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <Item label="Submitted" value={row.submittedAt.slice(0, 19).replace('T', ' ')} />
            <Item label="Reviewed" value={row.reviewedAt?.slice(0, 10) ?? '—'} />
            <Item label="Plan" value={`${row.planName} (${row.billingCycle})`} />
            <Item label="Amount" value={formatMarketingMoney(row.submittedAmountMinor, 'PHP')} />
            <Item label="Method" value={row.paymentMethodName} />
            <Item label="Transaction ref" value={row.transactionRef} />
            <Item label="CounselOne invoice" value={row.invoiceRef ?? '—'} />
          </dl>

          {row.adminRemarks ? (
            <Alert variant={row.status === 'rejected' ? 'error' : 'warning'}>{row.adminRemarks}</Alert>
          ) : (
            <Alert variant="info">Awaiting administrator verification. Your subscription is not active until approved.</Alert>
          )}

          {row.status === 'rejected' || row.status === 'info_required' ? (
            <Link
              to={`/app/${firmId}/settings/subscription/checkout`}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-midnight-navy px-4 text-sm font-medium text-white"
            >
              {row.status === 'rejected' ? 'Resubmit payment' : 'Update payment'}
            </Link>
          ) : null}

          <Link to={`/app/${firmId}/settings/subscription`} className="text-sm text-slate-teal hover:underline">
            Back to subscription
          </Link>
        </CardContent>
      </Card>
    </>
  )
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-medium text-midnight-navy">{value}</dd>
    </div>
  )
}