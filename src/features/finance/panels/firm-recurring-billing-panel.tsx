import { useQuery } from '@tanstack/react-query'
import { Alert } from '@/components/ui/alert'
import { AppLoader } from '@/components/layout/app-loader'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import { fetchFirmRetainerBalanceReport } from '@/features/finance/firm-finance-reports-api'
import { useFirm } from '@/features/firms/firm-provider'
import { formatMoney } from '@/lib/money'
import { formatUserError } from '@/lib/user-messages'

export function FirmRecurringBillingPanel({ firmId }: { firmId: string }) {
  const { firm } = useFirm()
  const currency = firm?.default_currency ?? 'PHP'

  const query = useQuery({
    queryKey: ['firm-retainer-balance-report', firmId, currency],
    queryFn: () => fetchFirmRetainerBalanceReport(firmId, currency),
  })

  if (query.isLoading) return <AppLoader variant="content" label="Loading retainer agreements…" />
  if (query.error) {
    return <Alert variant="error">{formatUserError(query.error, 'Could not load retainers.')}</Alert>
  }

  type RetainerRow = {
    id: string
    title: string
    matter: string
    status: string
    fee_amount: number | null
    hours_remaining: number
    hours_used: number
  }
  const rows: RetainerRow[] = (query.data?.rows ?? []).map((r, i) => ({
    id: String(i),
    title: r.title,
    matter: r.matter,
    status: r.status,
    fee_amount: r.fee_amount,
    hours_remaining: r.hours_remaining,
    hours_used: r.hours_used,
  }))

  return (
    <>
      <Alert variant="info" className="mb-4">
        Active retainer agreements are your recurring-style engagements. Automated invoice schedules are not enabled yet —
        bill using draft invoices when hours are consumed.
      </Alert>
      {rows.length === 0 ? (
        <Alert variant="info">No active retainer agreements. Create one under Finance → Retainers &amp; trust.</Alert>
      ) : (
        <FinanceDataTable
          rows={rows}
          columns={[
            { key: 'title', header: 'Agreement' },
            { key: 'matter', header: 'Matter' },
            { key: 'status', header: 'Status' },
            {
              key: 'fee_amount',
              header: 'Fee',
              align: 'right',
              render: (r) => (r.fee_amount != null ? formatMoney(Number(r.fee_amount), currency) : '—'),
            },
            {
              key: 'hours_remaining',
              header: 'Hours left',
              align: 'right',
              render: (r) => Number(r.hours_remaining).toFixed(2),
            },
            {
              key: 'hours_used',
              header: 'Hours used',
              align: 'right',
              render: (r) => Number(r.hours_used).toFixed(2),
            },
          ]}
        />
      )}
    </>
  )
}