import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AppLoader } from '@/components/layout/app-loader'
import { Alert } from '@/components/ui/alert'
import { PageHeader } from '@/components/layout/page-header'
import { Select } from '@/components/ui/select'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import { fetchPlatformNotificationDeliveries } from '@/features/platform/notification-outbox-api'

export function PlatformNotificationOutboxPage() {
  const [status, setStatus] = useState('all')

  const query = useQuery({
    queryKey: ['platform-notification-outbox', status],
    queryFn: () => fetchPlatformNotificationDeliveries(status),
    retry: false,
  })

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <PageHeader
        title="Notification outbox"
        description="Queued billing and trial reminders. Pending rows are sent by the notification delivery worker (pg_cron every 5 minutes) or immediately after invoice issue."
      />

      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-xs text-muted">
          Status
          <Select className="h-10 w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All</option>
            <option value="pending">Pending</option>
            <option value="sent">Sent</option>
            <option value="failed">Failed</option>
            <option value="skipped_no_provider">Skipped (no mail provider)</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        </label>
      </div>

      {query.isLoading ? <AppLoader variant="content" label="Loading outbox…" /> : null}
      {query.error ? (
        <Alert variant="error">
          Could not load outbox. Apply migration <code>20261129130000_platform_notification_outbox.sql</code>.
        </Alert>
      ) : null}

      {query.data ? (
        <FinanceDataTable
          rows={query.data.map((r) => ({
            id: r.id,
            firm: r.firm_name ?? '—',
            kind: r.kind,
            channel: r.channel,
            status: r.status,
            subject: r.subject ?? '—',
            to: r.recipient_email ?? '—',
            created: r.created_at.slice(0, 16).replace('T', ' '),
          }))}
          columns={[
            { key: 'created', header: 'Created' },
            { key: 'firm', header: 'Firm' },
            { key: 'kind', header: 'Kind' },
            { key: 'channel', header: 'Channel' },
            { key: 'status', header: 'Status' },
            { key: 'subject', header: 'Subject' },
            { key: 'to', header: 'Recipient' },
          ]}
          emptyLabel="No notification deliveries yet. Run the billing reminder scheduler or wait for the daily cron."
        />
      ) : null}
    </div>
  )
}