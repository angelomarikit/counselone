import { Button } from '@/components/ui/button'
import { FinanceFiltersBar } from '@/features/finance/components/finance-filters-bar'
import { FinanceSampleBanner } from '@/features/finance/components/finance-sample-banner'
import { FINANCIAL_REPORTS } from '@/features/finance/finance-sample-data'

export function FinanceReportsHubPanel() {
  return (
    <>
      <FinanceSampleBanner />
      <FinanceFiltersBar />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {FINANCIAL_REPORTS.map((title) => (
          <div key={title} className="flex flex-col justify-between rounded-xl border border-border bg-surface p-5 shadow-sm">
            <h3 className="font-medium text-midnight-navy">{title}</h3>
            <p className="mt-2 text-xs text-muted">Sample parameters and layout preview — exports are non-production in Phase 1.</p>
            <div className="mt-4 flex gap-2">
              <Button type="button" variant="ghost" size="sm">
                Preview
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled>
                PDF
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled>
                Excel
              </Button>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}