import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '@/components/ui/alert'
import { AppLoader } from '@/components/layout/app-loader'
import { Button } from '@/components/ui/button'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import {
  EMPTY_FINANCE_FILTERS,
  FinanceFiltersBar,
  type FinanceFiltersValue,
} from '@/features/finance/components/finance-filters-bar'
import { FinanceSectionTabs } from '@/features/finance/components/finance-section-tabs'
import { fetchFirmBirTaxSummary, fetchFirmPayments } from '@/features/finance/firm-finance-api'
import { fetchFirmPaymentReconciliationSummary } from '@/features/finance/firm-finance-reports-api'
import { FirmWhtRegisterPanel } from '@/features/finance/panels/firm-wht-register-panel'
import { useFirm } from '@/features/firms/firm-provider'
import { formatMoney } from '@/lib/money'
import { formatUserError } from '@/lib/user-messages'

const TABS = [
  { id: 'history', label: 'Payment History' },
  { id: 'unallocated', label: 'Unallocated Payments' },
  { id: 'recon', label: 'Reconciliation' },
  { id: 'wht', label: 'Withholding tax (2307)' },
]

export function FinancePaymentsPanel({ suppressBanner = false }: { suppressBanner?: boolean }) {
  const { firmId } = useParams<{ firmId: string }>()
  const { firm } = useFirm()
  const [tab, setTab] = useState('history')
  const [filters, setFilters] = useState<FinanceFiltersValue>(EMPTY_FINANCE_FILTERS)

  const taxQuery = useQuery({
    queryKey: ['firm-bir-tax-summary', firmId, firm?.default_currency],
    enabled: Boolean(firmId) && tab === 'wht',
    queryFn: () => fetchFirmBirTaxSummary(firmId!, firm?.default_currency),
  })

  const reconSummaryQuery = useQuery({
    queryKey: ['firm-payment-recon-summary', firmId, firm?.default_currency],
    enabled: Boolean(firmId) && tab === 'recon',
    queryFn: () => fetchFirmPaymentReconciliationSummary(firmId!, firm?.default_currency),
  })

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

  const allRaw = paymentsQuery.data ?? []
  const all = allRaw.filter((p) => {
    if (filters.dateFrom && (p.paid_on ?? '') < filters.dateFrom) return false
    if (filters.dateTo && (p.paid_on ?? '9999-12-31') > filters.dateTo) return false
    if (filters.clientName && p.client_name !== filters.clientName) return false
    return true
  })
  const rows =
    tab === 'unallocated'
      ? all.filter((p) => p.unallocated > 0.009)
      : tab === 'recon'
        ? all
        : all

  const reconRows =
    tab === 'recon'
      ? all.map((p) => ({
          ...p,
          status: p.unallocated > 0.009 ? 'Unallocated balance' : 'Fully allocated',
        }))
      : []

  return (
    <>
      <FinanceSectionTabs tabs={TABS} active={tab} onChange={setTab} />
      <FinanceFiltersBar value={filters} onApply={setFilters} />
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
      {tab === 'wht' && firmId ? (
        <>
          {taxQuery.data ? (
            <p className="mb-4 text-sm text-muted">
              Estimated percentage tax (non-VAT):{' '}
              {formatMoney(taxQuery.data.estimated_percentage_tax, taxQuery.data.currency)}
            </p>
          ) : null}
          <FirmWhtRegisterPanel firmId={firmId} />
        </>
      ) : null}

      {tab === 'recon' ? (
        <>
          {reconSummaryQuery.data ? (
            <Alert variant="info" className="mb-4">
              {reconSummaryQuery.data.payment_count} payment(s) · received{' '}
              {formatMoney(reconSummaryQuery.data.total_received, reconSummaryQuery.data.currency)} · allocated{' '}
              {formatMoney(reconSummaryQuery.data.total_allocated, reconSummaryQuery.data.currency)}
              {reconSummaryQuery.data.unallocated > 0.009
                ? ` · unallocated ${formatMoney(reconSummaryQuery.data.unallocated, reconSummaryQuery.data.currency)}`
                : ''}
            </Alert>
          ) : null}
        reconRows.length === 0 ? (
          <Alert variant="info">No payments to reconcile.</Alert>
        ) : (
          <FinanceDataTable
            rows={reconRows}
            columns={[
              { key: 'paid_on', header: 'Date' },
              { key: 'method', header: 'Method' },
              { key: 'status', header: 'Reconciliation' },
              {
                key: 'amount',
                header: 'Received',
                align: 'right',
                render: (r) => formatMoney(r.amount, r.currency),
              },
              {
                key: 'allocated',
                header: 'Applied to invoices',
                align: 'right',
                render: (r) => formatMoney(r.allocated, r.currency),
              },
              {
                key: 'unallocated',
                header: 'Variance',
                align: 'right',
                render: (r) => formatMoney(r.unallocated, r.currency),
              },
            ]}
          />
        )
        </>
      ) : tab === 'wht' ? null : rows.length === 0 ? (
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