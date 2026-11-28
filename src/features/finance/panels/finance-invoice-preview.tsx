import { formatMoney } from '@/lib/money'
import { cn } from '@/lib/utils'

export function FinanceInvoicePreview({ draft }: { draft?: boolean }) {
  const lineItems = [
    { desc: 'Legal consultation — corporate restructuring', qty: 12, unit: 7500, tax: 'VAT-exempt' },
    { desc: 'Document review and drafting', qty: 8, unit: 5500, tax: 'VAT-exempt' },
    { desc: 'Reimbursable filing fees (disbursement)', qty: 1, unit: 4500, tax: 'Out of scope' },
  ]
  const subtotal = lineItems.reduce((s, l) => s + l.qty * l.unit, 0)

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
        <div>
          <p className="font-display text-xl font-semibold">CounselOne Legal Services Inc.</p>
          <p className="mt-1 text-muted">12F One Corporate Centre, Ortigas Center, Pasig City</p>
          <p className="text-muted">TIN: 123-456-789-00000 · Branch 00000</p>
          <p className="mt-2 text-xs text-slate-teal">Non-VAT taxpayer (sample) — not shown as BIR-authorized unless verified</p>
        </div>
        <div className="text-right">
          <p className="text-xs uppercase text-muted">Invoice</p>
          <p className="font-display text-lg font-semibold">{draft ? 'DRAFT-0091' : 'INV-2026-0088'}</p>
          <p className="mt-2 text-muted">Invoice date: 28 Nov 2026</p>
          <p className="text-muted">Due date: 15 Dec 2026</p>
        </div>
      </header>

      <section className="mt-6 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase text-muted">Bill to</p>
          <p className="font-medium">Cebu Logistics Corp.</p>
          <p className="text-muted">Mandaue City, Cebu</p>
          <p className="text-muted">TIN: 987-654-321-00000</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase text-muted">Matter</p>
          <p className="font-medium">M-2026-0042 — Supply agreement review</p>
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
              <td className="py-3 px-2 text-right tabular-nums">{formatMoney(line.unit)}</td>
              <td className="py-3 pl-2 text-right tabular-nums">{formatMoney(line.qty * line.unit)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <footer className={cn('mt-6 flex justify-end')}>
        <div className="w-64 space-y-2 text-sm">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatMoney(subtotal)}</span>
          </div>
          <div className="flex justify-between text-muted">
            <span>VAT (0%)</span>
            <span>—</span>
          </div>
          <div className="flex justify-between border-t border-border pt-2 font-semibold">
            <span>Total</span>
            <span className="tabular-nums">{formatMoney(subtotal)}</span>
          </div>
        </div>
      </footer>

      <p className="mt-8 text-xs text-muted">
        This document is a Phase 1 layout preview. Withholding tax, VAT breakdowns, and official serial numbers appear only
        when registration and authorization are verified in firm settings.
      </p>
    </div>
  )
}