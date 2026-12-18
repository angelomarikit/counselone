import { CheckCircle2, FileText, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatMoney } from '@/lib/money'

export type DraftBillingCreatedSummary = {
  matterLabel: string
  clientName: string | null
  timeEntryCount: number
  timeMinutes: number
  expenseCount: number
  currency: string
  subtotal: number
  vat: number
  total: number
}

export function DraftBillingCreatedModal({
  summary,
  onClose,
}: {
  summary: DraftBillingCreatedSummary | null
  onClose: () => void
}) {
  if (!summary) return null

  const parts: string[] = []
  if (summary.timeEntryCount > 0) {
    parts.push(
      `${summary.timeEntryCount} time ${summary.timeEntryCount === 1 ? 'entry' : 'entries'} (${summary.timeMinutes} min)`,
    )
  }
  if (summary.expenseCount > 0) {
    parts.push(`${summary.expenseCount} expense${summary.expenseCount === 1 ? '' : 's'}`)
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-midnight-navy/50 p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="draft-billing-created-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-muted-gold/30 bg-surface shadow-(--shadow-elevated)">
        <div className="relative bg-linear-to-br from-midnight-navy via-midnight-navy to-[#1f3a4d] px-6 pb-8 pt-6 text-white">
          <button
            type="button"
            className="absolute right-3 top-3 rounded-lg p-2 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-muted-gold/20 ring-1 ring-muted-gold/40">
              <CheckCircle2 className="h-8 w-8 text-muted-gold" aria-hidden />
            </span>
            <div className="min-w-0 pt-1">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-gold/90">Draft billing</p>
              <h2 id="draft-billing-created-title" className="mt-1 text-xl font-semibold leading-snug">
                Added to pending statements
              </h2>
              <p className="mt-2 text-sm text-white/75">
                Your draft is ready below in <span className="text-white/95">Pending statements</span>. Issue or edit
                before sending to the client.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-4 px-6 py-5">
          <div className="rounded-xl border border-border/70 bg-warm-ivory/50 p-4">
            <div className="flex gap-3">
              <FileText className="mt-0.5 h-5 w-5 shrink-0 text-muted-gold" aria-hidden />
              <div className="min-w-0 flex-1 space-y-2 text-sm">
                <p className="font-medium text-midnight-navy">{summary.matterLabel}</p>
                {summary.clientName ? <p className="text-muted">Client · {summary.clientName}</p> : null}
                {parts.length ? <p className="text-muted">{parts.join(' · ')}</p> : null}
              </div>
            </div>
          </div>

          <dl className="space-y-2 rounded-xl border border-border/60 bg-surface px-4 py-3 text-sm tabular-nums">
            <div className="flex justify-between">
              <dt className="text-muted">Subtotal</dt>
              <dd className="font-medium text-midnight-navy">{formatMoney(summary.subtotal, summary.currency)}</dd>
            </div>
            {summary.vat > 0 ? (
              <div className="flex justify-between">
                <dt className="text-muted">VAT 12%</dt>
                <dd>{formatMoney(summary.vat, summary.currency)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-border/60 pt-2 text-base font-semibold text-midnight-navy">
              <dt>Total</dt>
              <dd>{formatMoney(summary.total, summary.currency)}</dd>
            </div>
          </dl>

          <Button type="button" className="h-11 w-full" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  )
}