import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { FinanceExportToolbar } from '@/features/finance/components/finance-export-toolbar'
import { FinanceFiltersBar } from '@/features/finance/components/finance-filters-bar'
import { FinanceSampleBanner } from '@/features/finance/components/finance-sample-banner'
import { FINANCIAL_REPORTS } from '@/features/finance/finance-sample-data'
import { fetchFirmBirTaxSummary, fetchFirmReceivablesSummary } from '@/features/finance/firm-finance-api'
import {
  fetchFirmCashDisbursementsJournal,
  fetchFirmCashReceiptsJournal,
  fetchFirmCollectionsReport,
  fetchFirmExpenseReportSummary,
  fetchFirmFinancialAuditTrail,
  fetchFirmRetainerBalanceReport,
  fetchFirmRevenueByClient,
  fetchFirmRevenueByLawyer,
  fetchFirmRevenueByMatter,
  fetchFirmTrustFundReport,
} from '@/features/finance/firm-finance-reports-api'
import { fetchFirmWithholdingTaxRegister } from '@/features/finance/firm-wht-api'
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
  const revenueByMatterQuery = useQuery({
    queryKey: ['firm-revenue-by-matter', firmId, currency],
    enabled: !isPlatform && Boolean(firmId),
    queryFn: () => fetchFirmRevenueByMatter(firmId!, currency),
  })
  const revenueByLawyerQuery = useQuery({
    queryKey: ['firm-revenue-by-lawyer', firmId, currency],
    enabled: !isPlatform && Boolean(firmId),
    queryFn: () => fetchFirmRevenueByLawyer(firmId!, currency),
  })
  const retainerReportQuery = useQuery({
    queryKey: ['firm-retainer-report', firmId, currency],
    enabled: !isPlatform && Boolean(firmId),
    queryFn: () => fetchFirmRetainerBalanceReport(firmId!, currency),
  })
  const trustReportQuery = useQuery({
    queryKey: ['firm-trust-report', firmId, currency],
    enabled: !isPlatform && Boolean(firmId),
    queryFn: () => fetchFirmTrustFundReport(firmId!, currency),
  })
  const cashReceiptsQuery = useQuery({
    queryKey: ['firm-cash-receipts', firmId, currency],
    enabled: !isPlatform && Boolean(firmId),
    queryFn: () => fetchFirmCashReceiptsJournal(firmId!, currency),
  })
  const cashDisbursementsQuery = useQuery({
    queryKey: ['firm-cash-disbursements', firmId, currency],
    enabled: !isPlatform && Boolean(firmId),
    queryFn: () => fetchFirmCashDisbursementsJournal(firmId!, currency),
  })
  const auditTrailQuery = useQuery({
    queryKey: ['firm-financial-audit', firmId],
    enabled: !isPlatform && Boolean(firmId),
    queryFn: () => fetchFirmFinancialAuditTrail(firmId!, 200),
  })
  const whtRegisterQuery = useQuery({
    queryKey: ['firm-wht-register', firmId],
    enabled: !isPlatform && Boolean(firmId),
    queryFn: () => fetchFirmWithholdingTaxRegister(firmId!),
  })

  const liveSections = (title: string): FinanceExportSection[] | null => {
    if (isPlatform || !overviewQuery.data) return null
    const ov = overviewQuery.data
    const cur = ov.currency

    if (title === 'Sales report') {
      const r = revenueByClientQuery.data
      if (!r?.rows?.length) return null
      return [{ title: 'Revenue by client', headers: ['Client', 'Revenue'], rows: r.rows.map((x) => [x.client, formatMoney(x.revenue, cur)]) }]
    }

    if (title === 'Revenue by client') {
      const r = revenueByClientQuery.data
      if (!r?.rows?.length) return null
      return [{ title: 'Revenue by client', headers: ['Client', 'Revenue'], rows: r.rows.map((x) => [x.client, formatMoney(x.revenue, cur)]) }]
    }

    if (title === 'Revenue by matter') {
      const r = revenueByMatterQuery.data
      if (!r?.rows?.length) return null
      return [{ title: 'Revenue by matter', headers: ['Matter', 'Revenue'], rows: r.rows.map((x) => [x.matter, formatMoney(x.revenue, cur)]) }]
    }

    if (title === 'Revenue by lawyer') {
      const r = revenueByLawyerQuery.data
      if (!r?.rows?.length) return null
      return [{ title: 'Revenue by lawyer', headers: ['Lawyer', 'Revenue'], rows: r.rows.map((x) => [x.lawyer, formatMoney(x.revenue, cur)]) }]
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
      const w = whtRegisterQuery.data
      if (!t && !w) return null
      const sections: FinanceExportSection[] = []
      if (w) {
        sections.push({
          title: '2307 register',
          headers: ['Client', 'ATC', 'Income', 'Withheld'],
          rows: (w.rows ?? []).map((x) => [x.client, x.atc_code, formatMoney(x.income_payment, cur), formatMoney(x.tax_withheld, cur)]),
        })
        sections.push({
          title: 'Register totals',
          headers: ['Metric', 'Amount'],
          rows: [
            ['Total income payments', formatMoney(w.total_income_payment, cur)],
            ['Total tax withheld', formatMoney(w.total_tax_withheld, cur)],
          ],
        })
      }
      if (t) {
        sections.push({
          title: 'Estimated percentage tax',
          headers: ['Metric', 'Amount'],
          rows: [['Non-VAT estimate', formatMoney(t.estimated_percentage_tax, t.currency)]],
        })
      }
      return sections.length ? sections : null
    }

    if (title === 'Retainer balance report') {
      const r = retainerReportQuery.data
      if (!r?.rows?.length) return null
      return [
        {
          title: 'Retainer balances',
          headers: ['Agreement', 'Matter', 'Status', 'Hours remaining'],
          rows: r.rows.map((x) => [
            x.title ?? '—',
            x.matter ?? '—',
            x.status ?? '—',
            String(x.hours_remaining ?? 0),
          ]),
        },
      ]
    }

    if (title === 'Client trust fund report') {
      const r = trustReportQuery.data
      if (!r) return null
      return [
        {
          title: 'Trust balances',
          headers: ['Account', 'Client', 'Matter', 'Balance'],
          rows: (r.rows ?? []).map((x) => [x.account, x.client, x.matter, formatMoney(x.balance, cur)]),
        },
        {
          title: 'Total trust balance',
          headers: ['Total'],
          rows: [['All accounts', formatMoney(r.total_balance, cur)]],
        },
      ]
    }

    if (title === 'Cash receipts journal') {
      const r = cashReceiptsQuery.data
      if (!r?.rows?.length) return null
      return [
        {
          title: 'Cash receipts (12 months)',
          headers: ['Date', 'Client', 'Invoice', 'Method', 'Amount'],
          rows: r.rows.map((x) => [x.date, x.client, x.invoice, x.method, formatMoney(Number(x.amount), cur)]),
        },
      ]
    }

    if (title === 'Cash disbursements journal') {
      const r = cashDisbursementsQuery.data
      if (!r?.rows?.length) return null
      return [
        {
          title: 'Cash disbursements (12 months)',
          headers: ['Date', 'Description', 'Reference', 'Amount'],
          rows: r.rows.map((x) => [x.date, x.description, x.reference, formatMoney(Number(x.amount), cur)]),
        },
      ]
    }

    if (title === 'Financial audit trail') {
      const r = auditTrailQuery.data
      if (!r?.rows?.length) return null
      return [
        {
          title: 'Finance audit events',
          headers: ['When', 'Action', 'Entity', 'Actor'],
          rows: r.rows.map((x) => [
            new Date(x.at).toLocaleString('en-PH'),
            x.action,
            x.entity_type,
            x.actor ?? '—',
          ]),
        },
      ]
    }

    if (title === 'VAT summary') {
      const t = taxQuery.data
      if (!t) return null
      return [
        {
          title: 'VAT summary',
          headers: ['Metric', 'Amount'],
          rows: [
            ['VATable sales', formatMoney(t.vatable_sales, t.currency)],
            ['Output VAT', formatMoney(t.output_vat, t.currency)],
            ['Eligible input VAT', formatMoney(t.eligible_input_vat, t.currency)],
            ['Estimated net VAT', formatMoney(t.estimated_net_vat, t.currency)],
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
              {liveSections(title)
                ? 'Live data from your firm ledger.'
                : isPlatform
                  ? 'Platform operator sample.'
                  : 'No rows yet — record invoices, payments, or expenses to populate this export.'}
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