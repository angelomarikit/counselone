import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { FinanceExportToolbar } from '@/features/finance/components/finance-export-toolbar'
import { FinanceFiltersBar } from '@/features/finance/components/finance-filters-bar'
import { FinanceSampleBanner } from '@/features/finance/components/finance-sample-banner'
import { FINANCIAL_REPORTS } from '@/features/finance/finance-sample-data'
import { fetchFirmBirTaxSummary, fetchFirmReceivablesSummary } from '@/features/finance/firm-finance-api'
import {
  fetchFirmCollectionsReport,
  fetchFirmExpenseReportSummary,
  fetchFirmRevenueByClient,
} from '@/features/finance/firm-finance-reports-api'
import { useFirmBillingOverview } from '@/features/finance/use-firm-billing-overview'
import { useFirm } from '@/features/firms/firm-provider'
import type { FinanceExportSection } from '@/lib/finance-report-export'
import { downloadFinanceExcel, downloadFinancePdf } from '@/lib/finance-report-export'
import { formatMoney } from '@/lib/money'

export function FinanceReportsHubPanel({
  suppressBanner = false,
  scope = 'firm',
}: {
  suppressBanner?: boolean
  scope?: 'firm' | 'platform'
}) {
  const { firmId } = useParams<{ firmId: string }>()
  const { firm } = useFirm()
  const isPlatform = scope === 'platform'
  const currency = firm?.default_currency ?? 'PHP'

  const overviewQuery = useFirmBillingOverview(!isPlatform ? firmId : undefined, currency)
  const arQuery = useQuery({
    queryKey: ['firm-receivables-summary', firmId, currency],
    enabled: !isPlatform && Boolean(firmId),
    queryFn: () => fetchFirmReceivablesSummary(firmId!, currency),
  })
  const taxQuery = useQuery({
    queryKey: ['firm-bir-tax-summary', firmId, currency],
    enabled: !isPlatform && Boolean(firmId),
    queryFn: () => fetchFirmBirTaxSummary(firmId!, currency),
  })
  const revenueByClientQuery = useQuery({
    queryKey: ['firm-revenue-by-client', firmId, currency],
    enabled: !isPlatform && Boolean(firmId),
    queryFn: () => fetchFirmRevenueByClient(firmId!, currency),
  })
  const collectionsReportQuery = useQuery({
    queryKey: ['firm-collections-report', firmId, currency],
    enabled: !isPlatform && Boolean(firmId),
    queryFn: () => fetchFirmCollectionsReport(firmId!, currency),
  })
  const expenseReportQuery = useQuery({
    queryKey: ['firm-expense-report', firmId, currency],
    enabled: !isPlatform && Boolean(firmId),
    queryFn: () => fetchFirmExpenseReportSummary(firmId!, currency),
  })

  const liveSections = (title: string): FinanceExportSection[] | null => {
    if (isPlatform || !overviewQuery.data) return null
    const ov = overviewQuery.data
    const cur = ov.currency

    if (title === 'Sales report' || title.includes('by client')) {
      const r = revenueByClientQuery.data
      if (!r?.rows?.length) return null
      return [{ title: 'Revenue by client', headers: ['Client', 'Revenue'], rows: r.rows.map((x) => [x.client, formatMoney(x.revenue, cur)]) }]
    }

    if (title === 'Collection report' || title.includes('Cash receipts')) {
      const c = collectionsReportQuery.data
      if (!c?.rows?.length) return null
      return [
        {
          title: 'Collections (12 months)',
          headers: ['Month', 'Method', 'Amount'],
          rows: c.rows.map((x) => [x.month, x.method, formatMoney(Number(x.amount), cur)]),
        },
      ]
    }

    if (title === 'Expense report') {
      const e = expenseReportQuery.data
      if (!e) return null
      return [
        { title: 'Approved expenses', headers: ['Total'], rows: [['Total', formatMoney(e.total, cur)]] },
        {
          title: 'By category',
          headers: ['Category', 'Amount'],
          rows: (e.by_category ?? []).map((x) => [x.category, formatMoney(Number(x.amount), cur)]),
        },
      ]
    }

    if (title === 'Accounts receivable aging') {
      return [
        {
          title: 'AR aging',
          headers: ['Bucket', 'Balance'],
          rows: ov.ar_aging.map((a) => [a.bucket, formatMoney(a.amount, cur)]),
        },
      ]
    }

    if (title === 'Withholding tax summary') {
      const t = taxQuery.data
      if (!t) return null
      return [
        {
          title: 'Estimated withholding / percentage tax',
          headers: ['Note', 'Amount'],
          rows: [
            ['Form 2307 tracking is manual until WHT module ships', '—'],
            ['Estimated percentage tax (non-VAT)', formatMoney(t.estimated_percentage_tax, t.currency)],
          ],
        },
      ]
    }

    if (title.includes('Receivable') || title.includes('AR')) {
      const ar = arQuery.data
      if (!ar) return null
      return [
        {
          title: 'Accounts receivable',
          headers: ['Metric', 'Amount'],
          rows: [
            ['Outstanding', formatMoney(ar.outstanding, cur)],
            ['Overdue', formatMoney(ar.overdue, cur)],
            ['Current', formatMoney(ar.current, cur)],
          ],
        },
        {
          title: 'Client balances',
          headers: ['Client', 'Matter', 'Balance', 'Due'],
          rows: ar.client_balances.map((b) => [b.client, b.matter, formatMoney(b.balance, cur), b.oldest]),
        },
      ]
    }

    if (title.includes('Revenue') || title.includes('Collections')) {
      return [
        {
          title: 'Key metrics',
          headers: ['Metric', 'Amount'],
          rows: [
            ['Total invoiced', formatMoney(ov.kpis.total_invoiced, cur)],
            ['Collections', formatMoney(ov.kpis.total_collections, cur)],
            ['Outstanding', formatMoney(ov.kpis.outstanding, cur)],
            ['Unbilled fees', formatMoney(ov.kpis.unbilled_fees, cur)],
          ],
        },
        {
          title: 'Revenue vs collections',
          headers: ['Month', 'Revenue', 'Collections'],
          rows: ov.revenue_vs_collections.map((r) => [r.month, formatMoney(r.revenue, cur), formatMoney(r.collections, cur)]),
        },
      ]
    }

    if (title.includes('Tax') || title.includes('VAT')) {
      const t = taxQuery.data
      if (!t) return null
      return [
        {
          title: 'Tax summary',
          headers: ['Metric', 'Amount'],
          rows: [
            ['Gross invoiced', formatMoney(t.gross_invoiced, t.currency)],
            ['VATable sales', formatMoney(t.vatable_sales, t.currency)],
            ['VAT-exempt sales', formatMoney(t.vat_exempt_sales, t.currency)],
            ['Output VAT', formatMoney(t.output_vat, t.currency)],
            ['Est. percentage tax', formatMoney(t.estimated_percentage_tax, t.currency)],
          ],
        },
      ]
    }

    if (title.includes('Trust') || title.includes('Retainer')) {
      return [
        {
          title: 'Trust & retainer KPIs',
          headers: ['Metric', 'Amount'],
          rows: [['Active retainer fees (summary)', formatMoney(ov.kpis.retainer_balances ?? 0, cur)]],
        },
      ]
    }

    return null
  }

  const reportSections = (title: string): FinanceExportSection[] => {
    const live = liveSections(title)
    if (live?.length) return live
    return [
      {
        title,
        headers: ['Field', 'Value'],
        rows: [
          ['Report', title],
          ['Scope', isPlatform ? 'Platform' : 'Firm'],
          ['Data', isPlatform ? 'Operator sample' : 'Connect data — select AR, Revenue, or Tax reports for live export'],
          ['Generated', new Date().toLocaleString('en-PH')],
        ],
      },
    ]
  }

  const exportSections: FinanceExportSection[] = [
    {
      title: 'Available reports',
      headers: ['Report', 'Data source'],
      rows: FINANCIAL_REPORTS.map((title) => [
        title,
        isPlatform
          ? 'Platform operator'
          : liveSections(title)
            ? 'Live firm billing'
            : 'Working paper shell',
      ]),
    },
  ]

  return (
    <>
      <FinanceExportToolbar
        reportTitle={isPlatform ? 'Platform Financial Reports' : 'Financial Reports'}
        subtitle={
          isPlatform
            ? 'Platform operator reports'
            : 'AR, revenue, and tax exports use live firm data when available'
        }
        fileBaseName={isPlatform ? 'counselone-platform-financial-reports' : 'counselone-firm-financial-reports'}
        sections={exportSections}
      />
      {suppressBanner ? null : <FinanceSampleBanner />}
      <FinanceFiltersBar />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {FINANCIAL_REPORTS.map((title) => (
          <div key={title} className="flex flex-col justify-between rounded-xl border border-border bg-surface p-5 shadow-sm">
            <h3 className="font-medium text-midnight-navy">{title}</h3>
            <p className="mt-2 text-xs text-muted">
              {liveSections(title) ? 'Live data from your firm ledger.' : 'Shell export — verify figures before filing.'}
            </p>
            <div className="mt-4 flex gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  downloadFinancePdf(
                    title,
                    isPlatform ? 'CounselOne platform' : `${firm?.name ?? 'Firm'} · client billing`,
                    reportSections(title),
                  )
                }
              >
                PDF
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-')
                  downloadFinanceExcel(`counselone-${isPlatform ? 'platform' : 'firm'}-report-${slug}`, reportSections(title))
                }}
              >
                Excel
              </Button>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}