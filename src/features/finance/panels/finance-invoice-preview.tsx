import { useFirm } from '@/features/firms/firm-provider'
import type { FirmInvoiceDocument } from '@/features/finance/invoice-document'
import { formatMatterLabel } from '@/lib/matter-label'
import { invoiceLineTableCells, isBillableTimeInvoiceLine } from '@/lib/invoice-line-display'
import { formatMoney } from '@/lib/money'
import { cn } from '@/lib/utils'

export function FinanceInvoicePreview({
  draft,
  document,
}: {
  draft?: boolean
  document?: FirmInvoiceDocument | null
}) {
  const { firm } = useFirm()

  const issuerName =
    document?.bir.registered_name || document?.firm.legal_name || firm?.legal_name?.trim() || firm?.name || 'Firm name'
  const displayName =
    document?.firm.name && document?.firm.legal_name && document.firm.name !== document.firm.legal_name
      ? document.firm.name
      : firm?.name && firm.legal_name && firm.name !== firm.legal_name
        ? firm.name
        : null
  const logoUrl = document?.firm.logo_url?.trim() || firm?.logo_url?.trim() || null
  const tin = document?.bir.tin || document?.firm.registration_number || firm?.registration_number?.trim() || null
  const currency = document?.invoice.currency ?? firm?.default_currency ?? 'PHP'

  const lineItems = document?.lines.length
    ? document.lines.map((l) => {
        const cells = invoiceLineTableCells(l)
        return {
          desc: l.description,
          isTime: isBillableTimeInvoiceLine(l),
          quantityDisplay: cells.quantityDisplay,
          unitPrice: Number(l.unit_price),
          total: cells.amount,
        }
      })
    : [
        {
          desc: 'No line items (select an invoice or create a draft)',
          isTime: false,
          quantityDisplay: '0',
          unitPrice: 0,
          total: 0,
        },
      ]

  const hasTimeLines = lineItems.some((l) => l.isTime)
  const quantityHeader = hasTimeLines ? 'Minutes' : 'Qty'
  const unitHeader = hasTimeLines ? 'Rate / hr' : 'Unit'

  const subtotal = document ? Number(document.invoice.subtotal) : 0
  const taxAmount = document ? Number(document.invoice.tax_amount) : 0
  const total = document ? Number(document.invoice.total) : subtotal
  const invNumber = document?.invoice.invoice_number ?? (draft ? 'DRAFT' : '—')
  const issueDate = document?.invoice.issue_date ?? '—'
  const dueDate = document?.invoice.due_date ?? '—'
  const clientName = document?.client?.display_name ?? 'Client name'
  const clientAddr = document?.client?.address ?? 'Client address'
  const matterLabel = document?.matter
    ? formatMatterLabel({
        reference_number: document.matter.reference_number,
        title: document.matter.title,
        clientCompanyName: document.client?.display_name ?? '',
      })
    : 'Matter reference — description'

  return (
    <div className="relative mx-auto max-w-[210mm] overflow-hidden rounded-lg border border-border bg-white p-10 text-[13px] text-midnight-navy shadow-lg">
      {(draft || document?.invoice.status === 'draft') && (
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center text-6xl font-bold uppercase tracking-widest text-midnight-navy/10"
          aria-hidden
        >
          Draft
        </div>
      )}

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
            {tin ? (
              <p className="mt-2 text-muted">TIN: {tin}</p>
            ) : (
              <p className="mt-2 text-xs text-muted">Add tax ID in Firm Settings.</p>
            )}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xs uppercase text-muted">Invoice</p>
          <p className="font-display text-lg font-semibold">{invNumber}</p>
          <p className="mt-2 text-muted">Invoice date: {issueDate}</p>
          <p className="text-muted">Due date: {dueDate}</p>
        </div>
      </header>

      <section className="mt-6 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase text-muted">Bill to</p>
          <p className="font-medium">{clientName}</p>
          <p className="text-muted">{clientAddr}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase text-muted">Matter</p>
          <p className="font-medium">{matterLabel}</p>
        </div>
      </section>

      <table className="mt-8 w-full border-collapse">
        <thead>
          <tr className="border-b border-border text-left text-xs uppercase text-muted">
            <th className="py-2 pr-2">Description</th>
            <th className="py-2 px-2 text-right">{quantityHeader}</th>
            <th className="py-2 px-2 text-right">{unitHeader}</th>
            <th className="py-2 pl-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {lineItems.map((line) => (
            <tr key={line.desc} className="border-b border-border/50">
              <td className="py-3 pr-2">{line.desc}</td>
              <td className="py-3 px-2 text-right tabular-nums">{line.quantityDisplay}</td>
              <td className="py-3 px-2 text-right tabular-nums">{formatMoney(line.unitPrice, currency)}</td>
              <td className="py-3 pl-2 text-right tabular-nums">{formatMoney(line.total, currency)}</td>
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
            <span>Tax</span>
            <span className="tabular-nums">{taxAmount > 0 ? formatMoney(taxAmount, currency) : '—'}</span>
          </div>
          <div className="flex justify-between border-t border-border pt-2 font-semibold">
            <span>Total</span>
            <span className="tabular-nums">{formatMoney(total, currency)}</span>
          </div>
        </div>
      </footer>
    </div>
  )
}