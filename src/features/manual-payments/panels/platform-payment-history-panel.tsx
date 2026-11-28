import { useQuery } from '@tanstack/react-query'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import { PlatformFinanceNotice } from '@/features/platform-finance/components/platform-finance-notice'
import { PaymentStatusBadge } from '@/features/manual-payments/components/payment-status-badge'
import { fetchPlatformPaymentSubmissions } from '@/features/manual-payments/manual-payment-api'
import { mapListRowToSubmission } from '@/features/manual-payments/manual-payment-mappers'
import { SAMPLE_VERIFICATION_QUEUE } from '@/features/manual-payments/manual-payment-sample-data'
import { Alert } from '@/components/ui/alert'
import {
  MANUAL_PAYMENT_OFFLINE_NOTICE,
  MANUAL_PAYMENT_PHASE1_NOTICE,
} from '@/features/manual-payments/payment-method-session'
import { formatMarketingMoney } from '@/lib/marketing-pricing'

export function PlatformPaymentHistoryPanel() {
  const query = useQuery({
    queryKey: ['platform-payment-submissions', 'all'],
    queryFn: async () => {
      const data = await fetchPlatformPaymentSubmissions()
      return data.map(mapListRowToSubmission)
    },
    retry: false,
  })

  const rows = query.isSuccess ? query.data : SAMPLE_VERIFICATION_QUEUE

  return (
    <div className="space-y-6">
      <PlatformFinanceNotice />
      <Alert variant="info">{MANUAL_PAYMENT_PHASE1_NOTICE}</Alert>
      {query.isError ? <Alert variant="warning">{MANUAL_PAYMENT_OFFLINE_NOTICE}</Alert> : null}
      <FinanceDataTable
        rows={rows.map((r) => ({ ...r }))}
        columns={[
          { key: 'reference', header: 'Reference' },
          { key: 'firmName', header: 'Firm' },
          { key: 'submittedAt', header: 'Submitted', render: (r) => r.submittedAt.slice(0, 10) },
          { key: 'reviewedAt', header: 'Reviewed', render: (r) => r.reviewedAt?.slice(0, 10) ?? '—' },
          {
            key: 'submittedAmountMinor',
            header: 'Amount',
            align: 'right',
            render: (r) => formatMarketingMoney(r.submittedAmountMinor, 'PHP'),
          },
          { key: 'status', header: 'Status', render: (r) => <PaymentStatusBadge status={r.status} /> },
        ]}
      />
    </div>
  )
}