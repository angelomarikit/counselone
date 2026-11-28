import { Alert } from '@/components/ui/alert'
import { FINANCE_SAMPLE_NOTICE } from '@/features/finance/finance-sample-data'

export function FinanceSampleBanner() {
  return (
    <Alert variant="info" className="mb-6">
      <strong>Phase 1 UI preview.</strong> {FINANCE_SAMPLE_NOTICE}
    </Alert>
  )
}