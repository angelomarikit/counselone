import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Alert } from '@/components/ui/alert'
import { AppLoader } from '@/components/layout/app-loader'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import { useFirm } from '@/features/firms/firm-provider'
import {
  fetchRetainerAgreements,
  fetchRetainerCurrentBalances,
} from '@/features/retainers/retainer-agreements-api'
import { normalizeCurrencyCode } from '@/lib/currencies'
import { formatMoney } from '@/lib/money'
import { formatMatterBrief } from '@/lib/matter-label'
import { formatUserError } from '@/lib/user-messages'

export function FirmRecurringBillingPanel({ firmId }: { firmId: string }) {
  const { hasPermission } = useFirm()

  const agreementsQuery = useQuery({
    queryKey: ['firm-recurring-retainers', firmId],
    enabled: Boolean(firmId) && hasPermission('retainer.read'),
    queryFn: () => fetchRetainerAgreements(firmId),
  })

  const balancesQuery = useQuery({
    queryKey: ['retainer-balances', firmId],
    enabled: Boolean(firmId) && hasPermission('retainer.read'),
    queryFn: () => fetchRetainerCurrentBalances(firmId),
  })

  const rows = useMemo(() => {
    const balanceBy = new Map((balancesQuery.data ?? []).map((b) => [b.retainer_id, b]))
    return (agreementsQuery.data ?? [])
      .filter((r) => r.status === 'active')
      .map((r) => {
        const b = balanceBy.get(r.id)
        return {
          id: r.id,
          title: r.title,
          matter: formatMatterBrief(r.matters),
          status: r.status,
          currency: normalizeCurrencyCode(r.currency),
          fee_amount: r.fee_amount,
          hours_remaining: b ? Number(b.remaining_hours) : Number(r.included_hours),
          hours_used: b ? Number(b.hours_used) : Number(r.hours_used),
        }
      })
  }, [agreementsQuery.data, balancesQuery.data])

  if (!hasPermission('retainer.read')) {
    return (
      <Alert variant="warning">
        You need retainer.read permission to view recurring billing agreements. Ask your managing partner to grant it.
      </Alert>
    )
  }

  if (agreementsQuery.isLoading || balancesQuery.isLoading) {
    return <AppLoader variant="content" label="Loading retainer agreements…" />
  }

  const error = agreementsQuery.error ?? balancesQuery.error
  if (error) {
    return <Alert variant="error">{formatUserError(error, 'Could not load retainers.')}</Alert>
  }

  return (
    <>
      <Alert variant="info" className="mb-4">
        Active retainer agreements are your recurring engagements (monthly hours and optional retainer fee). Bill fees on
        a schedule using <strong>Manual billing</strong> or time-based draft invoices.{' '}
        <Link to={`/app/${firmId}/finance/retainers-trust`} className="font-medium text-slate-teal underline">
          Manage agreements
        </Link>
      </Alert>
      {rows.length === 0 ? (
        <Alert variant="info">
          No active retainer agreements.{' '}
          <Link to={`/app/${firmId}/finance/retainers-trust`} className="font-medium text-slate-teal underline">
            Create one under Finance → Retainers &amp; trust
          </Link>
          .
        </Alert>
      ) : (
        <FinanceDataTable
          rows={rows}
          columns={[
            { key: 'title', header: 'Agreement' },
            { key: 'matter', header: 'Matter' },
            { key: 'status', header: 'Status' },
            {
              key: 'fee_amount',
              header: 'Monthly fee',
              align: 'right',
              render: (r) =>
                r.fee_amount != null ? formatMoney(Number(r.fee_amount), r.currency) : '—',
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