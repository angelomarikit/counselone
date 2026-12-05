import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Badge } from '@/components/ui/badge'
import { fetchFirmInvoices } from '@/features/finance/firm-finance-api'
import { formatMoney } from '@/lib/money'
import { isPendingPaymentStatus, referenceDisplay, statusDisplayLabel } from '@/lib/invoice-workflow'

export function FirmBillingInvoiceList({
  firmId,
  statusFilter,
}: {
  firmId: string
  statusFilter?: 'pending_payment' | 'pending' | 'draft' | 'issued' | 'statement_paid'
}) {
  const query = useQuery({
    queryKey: ['firm-finance-invoices', firmId],
    queryFn: () => fetchFirmInvoices(firmId),
  })

  const rows = (query.data ?? []).filter((i) => {
    if (statusFilter === 'pending_payment' || statusFilter === 'pending')
      return isPendingPaymentStatus(i.status)
    if (statusFilter === 'statement_paid') return i.status === 'statement_paid'
    if (statusFilter === 'draft') return i.status === 'draft'
    if (statusFilter === 'issued') return !['draft', 'pending', 'pending_payment', 'void'].includes(i.status)
    return true
  })

  if (query.isLoading) return <p className="text-sm text-muted">Loading invoices…</p>

  if (!rows.length) {
    return (
      <p className="text-sm text-muted">
        No invoices here yet.{' '}
        <Link to={`/app/${firmId}/finance/invoices`} className="text-slate-teal underline">
          Open invoice register
        </Link>
      </p>
    )
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="min-w-full text-sm">
        <thead className="bg-warm-ivory/60 text-left text-xs uppercase text-muted">
          <tr>
            <th className="px-4 py-3">Invoice</th>
            <th className="px-4 py-3">Client</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3 text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, 25).map((i) => (
            <tr key={i.id} className="border-t border-border/60">
              <td className="px-4 py-3 font-medium">{referenceDisplay(i)}</td>
              <td className="px-4 py-3">{i.client_name ?? '—'}</td>
              <td className="px-4 py-3">
                <Badge>{statusDisplayLabel(i.status)}</Badge>
              </td>
              <td className="px-4 py-3 text-right tabular-nums">{formatMoney(i.total, i.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}