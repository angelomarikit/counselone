import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import { PlatformFinanceNotice } from '@/features/platform-finance/components/platform-finance-notice'
import { PaymentReviewModal } from '@/features/manual-payments/components/payment-review-modal'
import { PaymentStatusBadge } from '@/features/manual-payments/components/payment-status-badge'
import { fetchPlatformPaymentSubmissions, reviewPaymentSubmission } from '@/features/manual-payments/manual-payment-api'
import { mapListRowToSubmission } from '@/features/manual-payments/manual-payment-mappers'
import { SAMPLE_VERIFICATION_QUEUE } from '@/features/manual-payments/manual-payment-sample-data'
import type { ManualPaymentStatus, ManualPaymentSubmission } from '@/features/manual-payments/manual-payment-types'
import { MANUAL_PAYMENT_OFFLINE_NOTICE } from '@/features/manual-payments/payment-method-session'
import { formatMarketingMoney } from '@/lib/marketing-pricing'

export function PlatformPaymentVerificationPanel() {
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<ManualPaymentSubmission | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const listQuery = useQuery({
    queryKey: ['platform-payment-submissions', statusFilter],
    queryFn: async () => {
      const status =
        statusFilter === 'all' ? undefined : (statusFilter as ManualPaymentStatus)
      const data = await fetchPlatformPaymentSubmissions(status)
      return data.map(mapListRowToSubmission)
    },
    retry: false,
  })

  const rows = listQuery.isSuccess ? listQuery.data : [...SAMPLE_VERIFICATION_QUEUE]
  const offline = listQuery.isError

  const stats = useMemo(() => {
    const pending = rows.filter((r) => r.status === 'pending_verification' || r.status === 'under_review')
    const approvedToday = rows.filter((r) => r.status === 'approved')
    const pendingAmount = pending.reduce((s, r) => s + r.submittedAmountMinor, 0)
    const collectionsToday = approvedToday.reduce((s, r) => s + r.submittedAmountMinor, 0)
    return {
      pending: pending.length,
      pendingAmount,
      approvedToday: approvedToday.length,
      collectionsToday,
      rejected: rows.filter((r) => r.status === 'rejected').length,
      info: rows.filter((r) => r.status === 'info_required').length,
    }
  }, [rows])

  const filtered = rows.filter((r) => {
    if (statusFilter !== 'all' && r.status !== statusFilter) return false
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      r.reference.toLowerCase().includes(q) ||
      r.firmName.toLowerCase().includes(q) ||
      r.transactionRef.includes(q)
    )
  })

  const reviewMutation = useMutation({
    mutationFn: async (args: { action: 'approve' | 'reject' | 'request_info'; remarks?: string }) => {
      if (!selected) return
      await reviewPaymentSubmission(selected.id, args.action, args.remarks)
    },
    onSuccess: async () => {
      setSelected(null)
      setActionError(null)
      await queryClient.invalidateQueries({ queryKey: ['platform-payment-submissions'] })
      await queryClient.invalidateQueries({ queryKey: ['platform-dashboard-metrics'] })
      await queryClient.invalidateQueries({ queryKey: ['platform-invoices'] })
      await queryClient.invalidateQueries({ queryKey: ['firm-subscription'] })
      await queryClient.invalidateQueries({ queryKey: ['firm-trial-banner'] })
      await queryClient.invalidateQueries({ queryKey: ['firm-workspace-banners'] })
    },
    onError: (e: Error) => setActionError(e.message),
  })

  return (
    <div className="space-y-6">
      <PlatformFinanceNotice />
      {offline ? <Alert variant="warning">{MANUAL_PAYMENT_OFFLINE_NOTICE}</Alert> : null}
      {actionError ? <Alert variant="error">{actionError}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Pending verification', value: String(stats.pending) },
          { label: 'Pending amount', value: formatMarketingMoney(stats.pendingAmount, 'PHP') },
          { label: 'Approved', value: String(stats.approvedToday) },
          { label: 'Verified collections', value: formatMarketingMoney(stats.collectionsToday, 'PHP') },
        ].map((s) => (
          <Card key={s.label}>
            <CardContent className="pt-6">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">{s.label}</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-midnight-navy">{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex-1 space-y-1 text-xs text-muted">
          Search
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Firm, reference, transaction #" className="h-10" />
        </label>
        <label className="w-full space-y-1 text-xs text-muted sm:w-48">
          Status
          <Select className="h-10 w-full" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All statuses</option>
            <option value="pending_verification">Pending verification</option>
            <option value="under_review">Under review</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="info_required">Info required</option>
          </Select>
        </label>
      </div>

      <Card>
        <CardHeader className="border-b border-border">
          <CardTitle className="text-base">Payment requests</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <FinanceDataTable
            rows={filtered.map((r) => ({ ...r }))}
            columns={[
              { key: 'reference', header: 'Reference' },
              { key: 'firmName', header: 'Firm' },
              {
                key: 'planName',
                header: 'Plan / method',
                render: (r) => `${r.planName} · ${r.paymentMethodName}`,
              },
              {
                key: 'submittedAmountMinor',
                header: 'Amount',
                align: 'right',
                render: (r) => formatMarketingMoney(r.submittedAmountMinor, 'PHP'),
              },
              {
                key: 'status',
                header: 'Status',
                render: (r) => <PaymentStatusBadge status={r.status} />,
              },
              {
                key: 'id',
                header: '',
                render: (r) => (
                  <Button type="button" size="sm" variant="ghost" onClick={() => setSelected(r)} disabled={offline}>
                    Review
                  </Button>
                ),
              },
            ]}
            emptyLabel="No matching payment submissions."
          />
        </CardContent>
      </Card>

      {selected ? (
        <PaymentReviewModal
          submission={selected}
          onClose={() => setSelected(null)}
          onApprove={() => reviewMutation.mutate({ action: 'approve' })}
          onReject={(reason) => reviewMutation.mutate({ action: 'reject', remarks: reason })}
          onRequestInfo={(note) => reviewMutation.mutate({ action: 'request_info', remarks: note })}
        />
      ) : null}
    </div>
  )
}