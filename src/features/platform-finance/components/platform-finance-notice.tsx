import { Alert } from '@/components/ui/alert'
import { PLATFORM_FINANCE_NOTICE } from '@/features/platform-finance/platform-finance-sample-data'

export function PlatformFinanceNotice() {
  return (
    <Alert variant="info" className="mb-6">
      <strong>Platform billing scope.</strong> {PLATFORM_FINANCE_NOTICE}
    </Alert>
  )
}