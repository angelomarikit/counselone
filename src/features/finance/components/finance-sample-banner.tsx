import { Alert } from '@/components/ui/alert'
import { FINANCE_SAMPLE_NOTICE } from '@/features/finance/finance-sample-data'

const FIRM_NOTICE =
  'These records belong to your law firm as an independent business. Invoices, receivables, and payments here are not CounselOne subscription charges — those are under Settings → Subscription & Plan.'

export function FinanceSampleBanner({ scope = 'firm' }: { scope?: 'firm' | 'platform' }) {
  const notice = scope === 'firm' ? FIRM_NOTICE : FINANCE_SAMPLE_NOTICE
  return (
    <Alert variant="info" className="mb-6">
      <strong>Phase 1 UI preview.</strong> {notice}
    </Alert>
  )
}