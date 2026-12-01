import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Alert } from '@/components/ui/alert'
import { AppLoader } from '@/components/layout/app-loader'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import { fetchFirmUnbilledByMatter } from '@/features/finance/firm-finance-reports-api'
import { formatMoney } from '@/lib/money'
import { formatUserError } from '@/lib/user-messages'

export function FirmUnbilledMattersPanel({ firmId }: { firmId: string }) {
  const query = useQuery({
    queryKey: ['firm-unbilled-by-matter', firmId],
    queryFn: () => fetchFirmUnbilledByMatter(firmId),
  })

  if (query.isLoading) return <AppLoader variant="content" label="Loading unbilled work…" />
  if (query.error) {
    return <Alert variant="error">{formatUserError(query.error, 'Could not load unbilled matters.')}</Alert>
  }

  const rows = (query.data?.rows ?? []).map((r) => ({ id: r.matter_id, ...r }))
  if (!rows.length) {
    return (
      <Alert variant="info">
        No unbilled billable time or approved expenses. Record time on matters or approve expenses first.
      </Alert>
    )
  }

  return (
    <>
      <p className="mb-4 text-sm text-muted">
        Create draft invoices from the{' '}
        <Link to={`/app/${firmId}/billing`} className="text-slate-teal underline">
          Create Billing
        </Link>{' '}
        tab by matter.
      </p>
      <FinanceDataTable
        rows={rows}
        columns={[
          { key: 'matter', header: 'Matter' },
          {
            key: 'time_count',
            header: 'Time entries',
            align: 'right',
            render: (r) => String(r.time_count),
          },
          {
            key: 'time_amount',
            header: 'Unbilled time',
            align: 'right',
            render: (r) => formatMoney(Number(r.time_amount)),
          },
          {
            key: 'expense_count',
            header: 'Expenses',
            align: 'right',
            render: (r) => String(r.expense_count),
          },
          {
            key: 'expense_amount',
            header: 'Unbilled expenses',
            align: 'right',
            render: (r) => formatMoney(Number(r.expense_amount)),
          },
        ]}
      />
    </>
  )
}