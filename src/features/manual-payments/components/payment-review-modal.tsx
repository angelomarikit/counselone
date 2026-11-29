import { useEffect, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getPaymentProofSignedUrl } from '@/features/manual-payments/manual-payment-api'
import type { ManualPaymentSubmission } from '@/features/manual-payments/manual-payment-types'
import { formatMarketingMoney } from '@/lib/marketing-pricing'

export function PaymentReviewModal({
  submission,
  onClose,
  onApprove,
  onReject,
  onRequestInfo,
}: {
  submission: ManualPaymentSubmission
  onClose: () => void
  onApprove: () => void
  onReject: (reason: string) => void
  onRequestInfo: (note: string) => void
}) {
  const [confirmApprove, setConfirmApprove] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [internalNote, setInternalNote] = useState('')

  const proofQuery = useQuery({
    queryKey: ['payment-proof-url', submission.proofStoragePath],
    enabled: Boolean(submission.proofStoragePath),
    queryFn: () => getPaymentProofSignedUrl(submission.proofStoragePath!),
    retry: false,
  })

  useEffect(() => {
    setConfirmApprove(false)
    setRejectReason('')
    setInternalNote('')
  }, [submission.id])

  const isPdf = submission.proofFileName?.toLowerCase().endsWith('.pdf')

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-midnight-navy/50 p-4 sm:items-center">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-surface shadow-xl">
        <header className="flex items-start justify-between border-b border-border px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-midnight-navy">Review payment</h2>
            <p className="text-sm text-muted">
              {submission.reference} · {submission.firmName}
            </p>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </header>

        <div className="space-y-4 px-6 py-5 text-sm">
          <dl className="grid gap-2 sm:grid-cols-2">
            <Detail label="Plan" value={`${submission.planName} (${submission.billingCycle})`} />
            <Detail label="Expected" value={formatMarketingMoney(submission.expectedAmountMinor, 'PHP')} />
            <Detail label="Submitted" value={formatMarketingMoney(submission.submittedAmountMinor, 'PHP')} />
            <Detail label="Method" value={submission.paymentMethodName} />
            <Detail label="Transaction ref" value={submission.transactionRef} />
            <Detail label="Payment date" value={submission.paidAt} />
            <Detail label="Sender" value={submission.senderName} />
            <Detail label="Subscription invoice" value={submission.invoiceRef ?? '—'} />
          </dl>

          {submission.remarks ? <p className="text-muted">Customer remarks: {submission.remarks}</p> : null}

          <div className="rounded-xl border border-border bg-warm-ivory/30 p-3">
            <p className="text-xs font-semibold uppercase text-muted">Proof of payment</p>
            {!submission.proofStoragePath ? (
              <p className="mt-2 text-muted">No file attached.</p>
            ) : proofQuery.isLoading ? (
              <p className="mt-2 text-muted">Loading proof…</p>
            ) : proofQuery.error ? (
              <p className="mt-2 text-muted">Could not load proof preview.</p>
            ) : isPdf ? (
              <a
                href={proofQuery.data}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block text-slate-teal underline"
              >
                Open {submission.proofFileName ?? 'proof'} (PDF)
              </a>
            ) : (
              <img
                src={proofQuery.data}
                alt="Payment proof"
                className="mt-3 max-h-64 w-full rounded-lg border border-border object-contain bg-white"
              />
            )}
          </div>

          <Alert variant="info">
            Approving activates or extends the firm&apos;s CounselOne subscription for one{' '}
            {submission.billingCycle === 'annual' ? 'year' : 'month'} and marks the linked platform invoice paid when present.
          </Alert>

          {confirmApprove ? (
            <div className="space-y-2 rounded-lg border border-success/30 bg-success/5 p-4">
              <p className="font-medium text-midnight-navy">Confirm approval</p>
              <p className="text-xs text-muted">
                This will set billing to <strong>active</strong> for <strong>{submission.firmName}</strong> ({submission.planName}).
              </p>
              <div className="flex gap-2">
                <Button type="button" variant="primary" onClick={onApprove}>
                  Confirm approve
                </Button>
                <Button type="button" variant="ghost" onClick={() => setConfirmApprove(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="primary" onClick={() => setConfirmApprove(true)}>
                Approve payment
              </Button>
              <Button type="button" variant="danger" disabled={!rejectReason.trim()} onClick={() => onReject(rejectReason)}>
                Reject
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={!internalNote.trim()}
                onClick={() => onRequestInfo(internalNote)}
              >
                Request info
              </Button>
            </div>
          )}

          <Field label="Rejection reason (required to reject)">
            <Input value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
          </Field>
          <Field label="Message to firm (request info / internal note)">
            <Input value={internalNote} onChange={(e) => setInternalNote(e.target.value)} />
          </Field>
        </div>
      </div>
    </div>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-medium text-midnight-navy">{value}</dd>
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <Label className="text-xs text-muted">{label}</Label>
      {children}
    </label>
  )
}