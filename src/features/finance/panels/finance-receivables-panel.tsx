import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import { FinanceExportToolbar } from '@/features/finance/components/finance-export-toolbar'
import { FinanceFiltersBar } from '@/features/finance/components/finance-filters-bar'
import { FinanceKpiGrid } from '@/features/finance/components/finance-kpi-grid'
import { FinanceSampleBanner } from '@/features/finance/components/finance-sample-banner'
import { AR_AGING } from '@/features/finance/finance-sample-data'
import { Button } from '@/components/ui/button'
import type { FinanceExportSection } from '@/lib/finance-report-export'
import { formatMoney } from '@/lib/money'
import { parsePlatformDashboardMetrics, formatPhp } from '@/features/platform/platform-billing-types'
import { supabase } from '@/lib/supabase'

const FIRM_CLIENT_BALANCES = [
  { id: 'c1', client: 'Cebu Logistics Corp.', matter: 'All matters', balance: 92000, oldest: '15 Dec 2026' },
  { id: 'c2', client: 'Meridian Holdings', matter: 'M-2026-0031', balance: 65000, oldest: '1 Dec 2026' },
  { id: 'c3', client: 'Tan & Associates', matter: 'M-2026-0018', balance: 38000, oldest: '10 Nov 2026' },
]

export function FinanceReceivablesPanel({
  suppressBanner = false,
  scope = 'firm',
}: {
  suppressBanner?: boolean
  scope?: 'firm' | 'platform'
}) {
  const isPlatform = scope === 'platform' || suppressBanner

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

  const kpiItems = isPlatform
    ? [
        { id: 'out', label: 'Outstanding subscription AR', value: outstanding },
        { id: 'od', label: 'Overdue subscription AR', value: overdue },
        { id: 'cur', label: 'Near due (14 days)', value: m?.near_due_count ?? 0 },
      ]
  : [
      { id: 'out', label: 'Outstanding invoices', value: 535500, trend: 'Sample' },
      { id: 'od', label: 'Overdue accounts', value: 198400, trend: 'Sample' },
      { id: 'cur', label: 'Current (not yet due)', value: 337100, trend: '—' },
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
    return FIRM_CLIENT_BALANCES
  }, [isPlatform, nearDue])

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
        : AR_AGING
      ).map((a) => [a.bucket, isPlatform ? formatPhp(a.amount) : formatMoney(a.amount)]),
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
      {suppressBanner ? null : <FinanceSampleBanner />}
      <FinanceFiltersBar />
      <FinanceKpiGrid items={kpiItems} currency={isPlatform ? 'PHP' : 'PHP'} />

      <div className="mt-8 flex flex-wrap gap-2">
        <Button type="button" variant="ghost" disabled>
          Send payment reminder
        </Button>
        <Button type="button" variant="ghost">
          Statement of account
        </Button>
      </div>

      <h2 className="mb-4 mt-8 font-display text-lg font-semibold text-midnight-navy">Aging summary</h2>
      <FinanceDataTable
        rows={(isPlatform
          ? [{ bucket: 'Outstanding (sent)', amount: outstanding }, { bucket: 'Overdue', amount: overdue }]
          : AR_AGING
        ).map((a, i) => ({ id: String(i), ...a }))}
        currency="PHP"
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
        currency="PHP"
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