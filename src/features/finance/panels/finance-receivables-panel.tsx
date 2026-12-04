import { useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Alert } from '@/components/ui/alert'
import { AppLoader } from '@/components/layout/app-loader'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import { FinanceExportToolbar } from '@/features/finance/components/finance-export-toolbar'
import { FinanceFiltersBar } from '@/features/finance/components/finance-filters-bar'
import { FinanceKpiGrid } from '@/features/finance/components/finance-kpi-grid'
import { FinanceSampleBanner } from '@/features/finance/components/finance-sample-banner'
import { fetchFirmReceivablesSummary } from '@/features/finance/firm-finance-api'
import { fetchFirmStatementOfAccount } from '@/features/finance/firm-finance-reports-api'
import { downloadFinancePdf } from '@/lib/finance-report-export'
import { useFirmBillingOverview } from '@/features/finance/use-firm-billing-overview'
import { useOptionalFirm } from '@/features/firms/firm-provider'
import { formatUserError } from '@/lib/user-messages'
import { Button } from '@/components/ui/button'
import type { FinanceExportSection } from '@/lib/finance-report-export'
import { formatMoney } from '@/lib/money'
import { parsePlatformDashboardMetrics, formatPhp } from '@/features/platform/platform-billing-types'
import { supabase } from '@/lib/supabase'

export function FinanceReceivablesPanel({
  suppressBanner = false,
  scope = 'firm',
}: {
  suppressBanner?: boolean
  scope?: 'firm' | 'platform'
}) {
  const { firmId } = useParams<{ firmId: string }>()
  const firmCtx = useOptionalFirm()
  const firm = firmCtx?.firm
  const isPlatform = scope === 'platform'

  const firmArQuery = useQuery({
    queryKey: ['firm-receivables-summary', firmId, firm?.default_currency],
    enabled: !isPlatform && Boolean(firmId),
    queryFn: () => fetchFirmReceivablesSummary(firmId!, firm?.default_currency),
  })

  const firmOverview = useFirmBillingOverview(!isPlatform ? firmId : undefined, firm?.default_currency)

  const metricsQuery = useQuery({
    queryKey: ['platform-ar-export-metrics'],
    enabled: isPlatform,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('platform_dashboard_metrics')
      if (error) throw error
      return parsePlatformDashboardMetrics(data)
    },
  })

  const m = metricsQuery.data
  const outstanding = m?.outstanding_php ?? 186400
  const overdue = m?.overdue_php ?? 62400
  const nearDue = m?.near_due_invoices ?? []

  const firmAr = firmArQuery.data
  const firmCurrency = firmAr?.currency ?? firm?.default_currency ?? 'PHP'

  const kpiItems = isPlatform
    ? [
        { id: 'out', label: 'Outstanding subscription AR', value: outstanding },
        { id: 'od', label: 'Overdue subscription AR', value: overdue },
        { id: 'cur', label: 'Near due (14 days)', value: m?.near_due_count ?? 0 },
      ]
    : [
        { id: 'out', label: 'Outstanding invoices', value: firmAr?.outstanding ?? 0 },
        { id: 'od', label: 'Overdue accounts', value: firmAr?.overdue ?? 0 },
        { id: 'cur', label: 'Current (not yet due)', value: firmAr?.current ?? 0 },
      ]

  const balanceRows = useMemo(() => {
    if (isPlatform && nearDue.length) {
      return nearDue.map((inv) => ({
        id: inv.id,
        client: inv.firm_name,
        matter: inv.invoice_number,
        balance: Number(inv.amount_php),
        oldest: inv.due_date,
      }))
    }
    if (isPlatform) {
      return [
        { id: 'p1', client: 'Meridian Law Group', matter: 'CO-2026-0091', balance: 14900, oldest: '2026-12-02' },
        { id: 'p2', client: 'Tan Litigation Desk', matter: 'CO-2026-0090', balance: 8900, oldest: '2026-12-05' },
      ]
    }
    return (firmAr?.client_balances ?? []).map((b) => ({
      id: b.id,
      client: b.client,
      matter: b.matter,
      balance: b.balance,
      oldest: b.oldest,
    }))
  }, [isPlatform, nearDue, firmAr?.client_balances])

  const firmAgingRows = useMemo(() => {
    const aging = firmOverview.data?.ar_aging ?? []
    return aging.map((a, i) => ({ id: String(i), bucket: a.bucket, amount: a.amount }))
  }, [firmOverview.data?.ar_aging])

  const formatAmount = (amount: number) => (isPlatform ? formatPhp(amount) : formatMoney(amount))

  const exportSections: FinanceExportSection[] = [
    {
      title: 'Summary',
      headers: ['Metric', 'Value'],
      rows: kpiItems.map((k) => [k.label, isPlatform ? formatPhp(k.value) : formatMoney(k.value)]),
    },
    {
      title: 'Aging summary',
      headers: ['Bucket', 'Balance'],
      rows: (isPlatform
        ? [
            { bucket: 'Current', amount: outstanding - overdue },
            { bucket: 'Overdue', amount: overdue },
          ]
        : firmAgingRows.map((a) => ({ bucket: a.bucket, amount: a.amount }))
      ).map((a) => [a.bucket, isPlatform ? formatPhp(a.amount) : formatMoney(a.amount, firmCurrency)]),
    },
    {
      title: isPlatform ? 'Firm subscription balances' : 'Client and matter balances',
      headers: isPlatform ? ['Firm', 'Invoice', 'Balance', 'Due'] : ['Client', 'Matter', 'Balance', 'Oldest due'],
      rows: balanceRows.map((r) => [
        r.client,
        r.matter,
        formatAmount(r.balance),
        r.oldest,
      ]),
    },
  ]

  if (isPlatform && metricsQuery.isLoading) {
    return <AppLoader variant="content" label="Loading subscription receivables…" />
  }

  if (isPlatform && metricsQuery.error) {
    return (
      <Alert variant="error">{formatUserError(metricsQuery.error, 'Could not load platform receivables.')}</Alert>
    )
  }

  if (!isPlatform && firmArQuery.isLoading) {
    return <AppLoader variant="content" label="Loading receivables…" />
  }

  if (!isPlatform && firmArQuery.error) {
    return <Alert variant="error">{formatUserError(firmArQuery.error, 'Could not load receivables.')}</Alert>
  }

  return (
    <>
      <FinanceExportToolbar
        reportTitle={isPlatform ? 'Platform Accounts Receivable' : 'Accounts Receivable'}
        subtitle={
          isPlatform
            ? 'CounselOne subscription receivables'
            : 'Firm client billing receivables'
        }
        fileBaseName={isPlatform ? 'counselone-platform-receivables' : 'counselone-firm-receivables'}
        sections={exportSections}
      />
      {suppressBanner || isPlatform ? null : <FinanceSampleBanner />}
      <FinanceFiltersBar />
      <FinanceKpiGrid items={kpiItems} currency={isPlatform ? 'PHP' : firmCurrency} />

      <div className="mt-8 flex flex-wrap gap-2">
        <Button type="button" variant="ghost" disabled title="Use scheduled client reminders in billing settings">
          Send payment reminder
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={isPlatform || !firmId}
          onClick={() => {
            void (async () => {
              if (!firmId) return
              const soa = await fetchFirmStatementOfAccount(firmId, firmCurrency)
              downloadFinancePdf(
                'Statement of account',
                `${firm?.name ?? 'Firm'} · as of ${soa.as_of}`,
                [
                  {
                    title: 'Outstanding by client',
                    headers: ['Client', 'Balance', 'Invoice', 'Due', 'Amount'],
                    rows: soa.clients.flatMap((c) =>
                      c.invoices.map((inv) => [
                        c.client,
                        formatMoney(c.total_balance, soa.currency),
                        inv.invoice_number,
                        inv.due_date ?? '—',
                        formatMoney(inv.balance, soa.currency),
                      ]),
                    ),
                  },
                ],
              )
            })()
          }}
        >
          Statement of account (PDF)
        </Button>
      </div>

      <h2 className="mb-4 mt-8 font-display text-lg font-semibold text-midnight-navy">Aging summary</h2>
      <FinanceDataTable
        rows={(isPlatform
          ? [{ bucket: 'Outstanding (sent)', amount: outstanding }, { bucket: 'Overdue', amount: overdue }]
          : firmAgingRows
        ).map((a, i) => ({ id: String(i), ...a }))}
        currency={isPlatform ? 'PHP' : firmCurrency}
        columns={[
          { key: 'bucket', header: 'Bucket' },
          { key: 'amount', header: 'Balance', align: 'right' },
        ]}
      />

      <h2 className="mb-4 mt-8 font-display text-lg font-semibold text-midnight-navy">
        {isPlatform ? 'Firm subscription balances' : 'Client & matter balances'}
      </h2>
      <FinanceDataTable
        rows={balanceRows}
        currency={isPlatform ? 'PHP' : firmCurrency}
        columns={[
          { key: 'client', header: isPlatform ? 'Firm' : 'Client' },
          { key: 'matter', header: isPlatform ? 'Invoice' : 'Matter' },
          { key: 'balance', header: 'Balance', align: 'right' },
          { key: 'oldest', header: isPlatform ? 'Due date' : 'Oldest due' },
        ]}
      />
    </>
  )
}