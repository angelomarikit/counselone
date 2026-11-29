import { useFirm } from '@/features/firms/firm-provider'
import { formatMoney } from '@/lib/money'
import { cn } from '@/lib/utils'

export function FinanceInvoicePreview({ draft }: { draft?: boolean }) {
  const { firm } = useFirm()

  const issuerName = firm?.legal_name?.trim() || firm?.name || 'Firm name'
  const displayName = firm?.name && firm.legal_name && firm.name !== firm.legal_name ? firm.name : null
  const logoUrl = firm?.logo_url?.trim() || null
  const registration = firm?.registration_number?.trim() || null

  const lineItems = [
    { desc: 'Legal consultation — corporate restructuring', qty: 12, unit: 7500, tax: 'VAT-exempt' },
    { desc: 'Document review and drafting', qty: 8, unit: 5500, tax: 'VAT-exempt' },
    { desc: 'Reimbursable filing fees (disbursement)', qty: 1, unit: 4500, tax: 'Out of scope' },
  ]
  const subtotal = lineItems.reduce((s, l) => s + l.qty * l.unit, 0)
  const currency = firm?.default_currency ?? 'PHP'

  return (
    <div className="relative mx-auto max-w-[210mm] overflow-hidden rounded-lg border border-border bg-white p-10 text-[13px] text-midnight-navy shadow-lg">
      {draft ? (
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center text-6xl font-bold uppercase tracking-widest text-midnight-navy/10"
          aria-hidden
        >
          Draft
        </div>
      ) : null}

      <header className="flex justify-between gap-6 border-b border-border pb-6">
        <div className="flex min-w-0 gap-4">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt=""
              className="h-16 w-16 shrink-0 rounded-lg border border-border object-contain bg-white p-1"
            />
          ) : (
            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-border bg-warm-ivory/50 text-xs font-semibold text-muted"
              aria-hidden
            >
              {issuerName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="font-display text-xl font-semibold">{issuerName}</p>
            {displayName ? <p className="text-sm text-muted">{displayName}</p> : null}
            {registration ? (
              <p className="mt-2 text-muted">Registration / TIN: {registration}</p>
            ) : (
              <p className="mt-2 text-xs text-muted">Add registration or TIN under Settings → Firm.</p>
            )}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xs uppercase text-muted">Invoice</p>
          <p className="font-display text-lg font-semibold">{draft ? 'DRAFT' : 'INV-2026-0088'}</p>
          <p className="mt-2 text-muted">Invoice date: 28 Nov 2026</p>
          <p className="text-muted">Due date: 15 Dec 2026</p>
        </div>
      </header>

      <section className="mt-6 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase text-muted">Bill to</p>
          <p className="font-medium">Client name</p>
          <p className="text-muted">Client address</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase text-muted">Matter</p>
          <p className="font-medium">Matter reference — description</p>
        </div>
      </section>

      <table className="mt-8 w-full border-collapse">
        <thead>
          <tr className="border-b border-border text-left text-xs uppercase text-muted">
            <th className="py-2 pr-2">Description</th>
            <th className="py-2 px-2 text-right">Qty</th>
            <th className="py-2 px-2 text-right">Unit</th>
            <th className="py-2 pl-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {lineItems.map((line) => (
            <tr key={line.desc} className="border-b border-border/50">
              <td className="py-3 pr-2">
                {line.desc}
                <span className="mt-0.5 block text-xs text-muted">{line.tax}</span>
              </td>
              <td className="py-3 px-2 text-right tabular-nums">{line.qty}</td>
              <td className="py-3 px-2 text-right tabular-nums">{formatMoney(line.unit, currency)}</td>
              <td className="py-3 pl-2 text-right tabular-nums">{formatMoney(line.qty * line.unit, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <footer className={cn('mt-6 flex justify-end')}>
        <div className="w-64 space-y-2 text-sm">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatMoney(subtotal, currency)}</span>
          </div>
          <div className="flex justify-between text-muted">
            <span>VAT</span>
            <span>—</span>
          </div>
          <div className="flex justify-between border-t border-border pt-2 font-semibold">
            <span>Total</span>
            <span className="tabular-nums">{formatMoney(subtotal, currency)}</span>
          </div>
        </div>
      </footer>
    </div>
  )
}