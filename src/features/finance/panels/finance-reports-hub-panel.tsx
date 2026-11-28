import { Button } from '@/components/ui/button'
import { FinanceExportToolbar } from '@/features/finance/components/finance-export-toolbar'
import { FinanceFiltersBar } from '@/features/finance/components/finance-filters-bar'
import { FinanceSampleBanner } from '@/features/finance/components/finance-sample-banner'
import { FINANCIAL_REPORTS } from '@/features/finance/finance-sample-data'
import type { FinanceExportSection } from '@/lib/finance-report-export'
import { downloadFinanceExcel, downloadFinancePdf } from '@/lib/finance-report-export'

export function FinanceReportsHubPanel({
  suppressBanner = false,
  scope = 'firm',
}: {
  suppressBanner?: boolean
  scope?: 'firm' | 'platform'
}) {
  const isPlatform = scope === 'platform'
  const exportSections: FinanceExportSection[] = [
    {
      title: 'Available reports',
      headers: ['Report', 'Scope'],
      rows: FINANCIAL_REPORTS.map((title) => [
        title,
        isPlatform ? 'CounselOne platform operator' : 'Law firm client billing',
      ]),
    },
  ]

  const reportSections = (title: string): FinanceExportSection[] => [
    {
      title,
      headers: ['Field', 'Value'],
      rows: [
        ['Report', title],
        ['Scope', isPlatform ? 'Platform' : 'Firm'],
        ['Status', 'Phase 1 working paper — sample layout'],
        ['Generated', new Date().toLocaleString('en-PH')],
      ],
    },
  ]

  return (
    <>
      <FinanceExportToolbar
        reportTitle={isPlatform ? 'Platform Financial Reports' : 'Financial Reports'}
        subtitle="Report catalog export — individual reports can be downloaded below"
        fileBaseName={isPlatform ? 'counselone-platform-financial-reports' : 'counselone-firm-financial-reports'}
        sections={exportSections}
      />
      {suppressBanner ? null : <FinanceSampleBanner />}
      <FinanceFiltersBar />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {FINANCIAL_REPORTS.map((title) => (
          <div key={title} className="flex flex-col justify-between rounded-xl border border-border bg-surface p-5 shadow-sm">
            <h3 className="font-medium text-midnight-navy">{title}</h3>
            <p className="mt-2 text-xs text-muted">Export as PDF (print) or Excel (CSV) working paper.</p>
            <div className="mt-4 flex gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => downloadFinancePdf(title, 'CounselOne financial report working paper', reportSections(title))}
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