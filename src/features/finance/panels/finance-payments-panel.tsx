import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Alert } from '@/components/ui/alert'
import { AppLoader } from '@/components/layout/app-loader'
import { Button } from '@/components/ui/button'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import { FinanceFiltersBar } from '@/features/finance/components/finance-filters-bar'
import { FinanceSectionTabs } from '@/features/finance/components/finance-section-tabs'
import { fetchFirmPayments } from '@/features/finance/firm-finance-api'
import { formatMoney } from '@/lib/money'
import { formatUserError } from '@/lib/user-messages'

const TABS = [
  { id: 'history', label: 'Payment History' },
  { id: 'unallocated', label: 'Unallocated Payments' },
]

export function FinancePaymentsPanel({ suppressBanner = false }: { suppressBanner?: boolean }) {
  const { firmId } = useParams<{ firmId: string }>()
  const [tab, setTab] = useState('history')

  const paymentsQuery = useQuery({
    queryKey: ['firm-finance-payments', firmId],
    enabled: Boolean(firmId) && !suppressBanner,
    queryFn: () => fetchFirmPayments(firmId!),
  })

  if (!suppressBanner && paymentsQuery.isLoading) {
    return <AppLoader variant="content" label="Loading payments…" />
  }

  if (!suppressBanner && paymentsQuery.error) {
    return <Alert variant="error">{formatUserError(paymentsQuery.error, 'Could not load payments.')}</Alert>
  }

  const all = paymentsQuery.data ?? []
  const rows =
    tab === 'unallocated'
      ? all.filter((p) => p.unallocated > 0.009)
      : all

  return (
    <>
      <FinanceSectionTabs tabs={TABS} active={tab} onChange={setTab} />
      <FinanceFiltersBar />
      <p className="mb-4 text-sm text-muted">
        Collections recorded against client invoices. To record a new payment, open{' '}
        {firmId ? (
          <Link to={`/app/${firmId}/billing`} className="text-slate-teal underline">
            Billing
          </Link>
        ) : (
          'Billing'
        )}
        .
      </p>
      {firmId ? (
        <Link
          to={`/app/${firmId}/billing`}
          className="mb-6 inline-flex h-10 items-center rounded-lg border border-midnight-navy bg-midnight-navy px-4 text-sm font-medium text-white hover:bg-[#1f3a4d]"
        >
          Record payment (Billing)
        </Link>
      ) : (
        <Button type="button" variant="primary" className="mb-6" disabled>
          Record payment
        </Button>
      )}
      {rows.length === 0 ? (
        <Alert variant="info">No payments recorded yet for this firm.</Alert>
      ) : (
        <FinanceDataTable
          rows={rows}
          columns={[
            { key: 'paid_on', header: 'Date' },
            { key: 'method', header: 'Method' },
            { key: 'client_name', header: 'Client', render: (r) => r.client_name ?? '—' },
            {
              key: 'amount',
              header: 'Cash received',
              align: 'right',
              render: (r) => formatMoney(r.amount, r.currency),
            },
            {
              key: 'allocated',
              header: 'Allocated',
              align: 'right',
              render: (r) => formatMoney(r.allocated, r.currency),
            },
            {
              key: 'unallocated',
              header: 'Unallocated',
              align: 'right',
              render: (r) => formatMoney(r.unallocated, r.currency),
            },
            { key: 'reference', header: 'Reference', render: (r) => r.reference ?? '—' },
          ]}
        />
      )}
    </>
  )
}