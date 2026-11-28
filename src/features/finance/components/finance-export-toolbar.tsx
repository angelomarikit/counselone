import { Download, FileSpreadsheet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { FinanceExportSection } from '@/lib/finance-report-export'
import { downloadFinanceExcel, downloadFinancePdf } from '@/lib/finance-report-export'

export function FinanceExportToolbar({
  reportTitle,
  subtitle,
  fileBaseName,
  sections,
}: {
  reportTitle: string
  subtitle?: string
  fileBaseName: string
  sections: FinanceExportSection[]
}) {
  const disabled = !sections.some((s) => s.rows.length > 0)

  return (
    <div className="mb-6 flex flex-wrap items-center justify-end gap-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={disabled}
        onClick={() =>
          downloadFinancePdf(reportTitle, subtitle ?? 'CounselOne financial working paper', sections)
        }
      >
        <Download className="h-4 w-4" />
        Download PDF
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={disabled}
        onClick={() => downloadFinanceExcel(fileBaseName, sections)}
      >
        <FileSpreadsheet className="h-4 w-4" />
        Download Excel
      </Button>
    </div>
  )
}