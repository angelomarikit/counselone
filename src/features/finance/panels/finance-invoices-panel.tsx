import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/alert'
import { AppLoader } from '@/components/layout/app-loader'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import {
  EMPTY_FINANCE_FILTERS,
  FinanceFiltersBar,
  type FinanceFiltersValue,
} from '@/features/finance/components/finance-filters-bar'
import { FinanceInvoicePreview } from '@/features/finance/panels/finance-invoice-preview'
import { FinanceSectionTabs } from '@/features/finance/components/finance-section-tabs'
import { fetchFirmInvoices } from '@/features/finance/firm-finance-api'
import { downloadInvoicePdf, fetchFirmInvoiceDocument } from '@/features/finance/invoice-document'
import { formatMoney } from '@/lib/money'
import { formatUserError } from '@/lib/user-messages'
import { issueBillingStatement, markBillingStatementPaid } from '@/features/billing/billing-transaction-api'
import { InvoiceRecipientDialog } from '@/features/billing/invoice-recipient-dialog'
import { resendClientBillingStatementNotification } from '@/features/finance/billing-notifications-api'
import { flushFirmPendingEmails } from '@/lib/flush-firm-emails'
import { useQueryClient } from '@tanstack/react-query'
import {
  isPendingPaymentStatus,
  isStatementPaidReadyForInvoice,
  referenceDisplay,
  statusDisplayLabel,
} from '@/lib/invoice-workflow'

const TABS = [
  { id: 'register', label: 'Invoice Register' },
  { id: 'pending_payment', label: 'Pending payment' },
  { id: 'statement_paid', label: 'Paid (ready to invoice)' },
  { id: 'drafts', label: 'Draft (legacy)' },
  { id: 'issued', label: 'Issued' },
  { id: 'partial', label: 'Partially Paid' },
  { id: 'paid', label: 'Paid' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'void', label: 'Voided' },
]

const STATUS_CLASS: Record<string, string> = {
  draft: 'border-warning/40 bg-warning/10',
  pending: 'border-warning/40 bg-warning/10',
  pending_payment: 'border-warning/40 bg-warning/10',
  statement_paid: 'border-success/30 bg-success/10',
  issued: 'border-border',
  partially_paid: 'border-warning/40 bg-warning/10',
  overdue: 'border-error/40 bg-error/10 text-error',
  paid: 'border-success/40 bg-success/10',
  void: 'border-border text-muted',
}

function isOverdue(row: { status: string; due_date: string | null; total: number; amount_paid: number }) {
  if (row.status !== 'issued' && row.status !== 'partially_paid') return false
  if (!row.due_date) return false
  return row.due_date < new Date().toISOString().slice(0, 10) && row.total > row.amount_paid
}

export function FinanceInvoicesPanel() {
  const { firmId } = useParams<{ firmId: string }>()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState('register')
  const [actionError, setActionError] = useState<string | null>(null)
  const [filters, setFilters] = useState<FinanceFiltersValue>(EMPTY_FINANCE_FILTERS)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [recipientInvoiceId, setRecipientInvoiceId] = useState<string | null>(null)
  const [recipientMode, setRecipientMode] = useState<'issue_statement' | 'resend_statement'>('issue_statement')

  const invoicesQuery = useQuery({
    queryKey: ['firm-finance-invoices', firmId],
    enabled: Boolean(firmId),
    queryFn: () => fetchFirmInvoices(firmId!),
  })

  const previewQuery = useQuery({
    queryKey: ['firm-invoice-document', firmId, previewId],
    enabled: Boolean(firmId && previewId),
    queryFn: () => fetchFirmInvoiceDocument(firmId!, previewId!),
  })

  const rows = useMemo(() => {
    let list = invoicesQuery.data ?? []
    if (filters.dateFrom) list = list.filter((i) => (i.issue_date ?? '') >= filters.dateFrom)
    if (filters.dateTo) list = list.filter((i) => (i.issue_date ?? '9999-12-31') <= filters.dateTo)
    if (filters.clientName) list = list.filter((i) => i.client_name === filters.clientName)
    if (filters.matterRef) list = list.filter((i) => (i.matter_label ?? '').startsWith(filters.matterRef))
    if (tab === 'register') return list
    if (tab === 'overdue') return list.filter(isOverdue)
    if (tab === 'pending_payment') return list.filter((i) => isPendingPaymentStatus(i.status))
    if (tab === 'statement_paid') return list.filter((i) => i.status === 'statement_paid')
    if (tab === 'drafts') return list.filter((i) => i.status === 'draft')
    if (tab === 'issued') return list.filter((i) => i.status === 'issued' && !isOverdue(i))
    if (tab === 'partial') return list.filter((i) => i.status === 'partially_paid')
    if (tab === 'paid') return list.filter((i) => i.status === 'paid')
    if (tab === 'void') return list.filter((i) => i.status === 'void')
    return list
  }, [invoicesQuery.data, tab, filters])

  if (!firmId) return null

  if (invoicesQuery.isLoading) {
    return <AppLoader variant="content" label="Loading invoices…" />
  }

  if (invoicesQuery.error) {
    return <Alert variant="error">{formatUserError(invoicesQuery.error, 'Could not load invoices.')}</Alert>
  }

  const empty = (invoicesQuery.data ?? []).length === 0

  const issueStatementWithRecipients = async (invoiceId: string, contactIds: string[]) => {
    setActionError(null)
    try {
      const result = await issueBillingStatement(firmId!, invoiceId, null, { recipientContactIds: contactIds })
      if (result.notification?.skipped_email) {
        setActionError('Billing statement issued. No recipients selected or no email on file.')
      } else {
        try {
          await flushFirmPendingEmails(firmId!)
        } catch {
          /* cron worker */
        }
      }
      await queryClient.invalidateQueries({ queryKey: ['firm-finance-invoices', firmId] })
    } catch (err) {
      setActionError(formatUserError(err, 'Could not issue billing statement.'))
    }
  }

  const resendStatementWithRecipients = async (invoiceId: string, contactIds: string[]) => {
    setActionError(null)
    try {
      const result = await resendClientBillingStatementNotification(firmId!, invoiceId, contactIds)
      if (result.skipped_email) {
        setActionError('No recipients selected or no email on file.')
      } else {
        try {
          await flushFirmPendingEmails(firmId!)
        } catch {
          /* cron worker */
        }
      }
    } catch (err) {
      setActionError(formatUserError(err, 'Could not resend billing statement email.'))
    }
  }

  return (
    <>
      {empty ? (
        <Alert variant="info" className="mb-6">
          No client invoices yet. Generate a billing statement on{' '}
          <Link to={`/app/${firmId}/billing`} className="font-medium text-slate-teal underline">
            Billing
          </Link>
          — billing statement issued → <strong>Pending payment</strong> → mark paid → issue invoice.
        </Alert>
      ) : null}
      {actionError ? <Alert variant="error" className="mb-4">{actionError}</Alert> : null}
      <FinanceSectionTabs tabs={TABS} active={tab} onChange={setTab} />
      <FinanceFiltersBar value={filters} onApply={setFilters} />
      <div className="mb-6 flex flex-wrap gap-2">
        <Link
          to={`/app/${firmId}/billing`}
          className="inline-flex h-10 items-center rounded-lg border border-midnight-navy bg-midnight-navy px-4 text-sm font-medium text-white hover:bg-[#1f3a4d]"
        >
          Create & issue (Billing)
        </Link>
        <Button
          type="button"
          variant="ghost"
          disabled={!previewId}
          onClick={() => {
            if (previewQuery.data) downloadInvoicePdf(previewQuery.data)
          }}
        >
          PDF export
        </Button>
      </div>
      <FinanceDataTable
        rows={rows}
        columns={[
          {
            key: 'invoice_number',
            header: 'BS / INV',
            render: (r) => referenceDisplay(r),
          },
          { key: 'client_name', header: 'Client', render: (r) => r.client_name ?? '—' },
          { key: 'matter_label', header: 'Matter', render: (r) => r.matter_label ?? '—' },
          {
            key: 'status',
            header: 'Status',
            render: (r) => (
              <Badge className={STATUS_CLASS[isOverdue(r) ? 'overdue' : r.status] ?? ''}>
                {isOverdue(r) ? 'Overdue' : statusDisplayLabel(r.status)}
              </Badge>
            ),
          },
          {
            key: 'total',
            header: 'Total',
            align: 'right',
            render: (r) => formatMoney(r.total, r.currency),
          },
          {
            key: 'balance',
            header: 'Balance',
            align: 'right',
            render: (r) => formatMoney(Math.max(r.total - r.amount_paid, 0), r.currency),
          },
          { key: 'due_date', header: 'Due', render: (r) => r.due_date ?? '—' },
          {
            key: 'actions',
            header: '',
            render: (r) => (
              <div className="flex flex-wrap justify-end gap-1">
                {r.status === 'draft' ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation()
                      setRecipientMode('issue_statement')
                      setRecipientInvoiceId(r.id)
                    }}
                  >
                    Issue BS
                  </Button>
                ) : null}
                {isPendingPaymentStatus(r.status) && r.billing_statement_number ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation()
                      setRecipientMode('resend_statement')
                      setRecipientInvoiceId(r.id)
                    }}
                  >
                    Resend BS email
                  </Button>
                ) : null}
                {isPendingPaymentStatus(r.status) ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation()
                      setActionError(null)
                      void markBillingStatementPaid(firmId!, r.id)
                        .then(async (result) => {
                          if (!result.invoice?.notification?.skipped_email) {
                            try {
                              await flushFirmPendingEmails(firmId!)
                            } catch {
                              /* worker */
                            }
                          }
                          await queryClient.invalidateQueries({ queryKey: ['firm-finance-invoices', firmId] })
                        })
                        .catch((err) => setActionError(formatUserError(err, 'Could not confirm payment.')))
                    }}
                  >
                    Client paid
                  </Button>
                ) : null}
                {isStatementPaidReadyForInvoice(r.status) && !r.invoice_number ? (
                  <Link
                    to={`/app/${firmId}/billing`}
                    className="inline-flex h-8 items-center px-2 text-xs font-medium text-slate-teal underline"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Issue invoice →
                  </Link>
                ) : null}
              </div>
            ),
          },
        ]}
        onRowClick={(r) => setPreviewId(r.id)}
      />
      <div className="mt-10">
        <h2 className="mb-4 font-display text-lg font-semibold text-midnight-navy">
          Invoice preview {previewId ? '' : '(select a row)'}
        </h2>
        <FinanceInvoicePreview
          draft={previewQuery.data?.invoice.status === 'draft'}
          document={previewQuery.data ?? null}
        />
      </div>

      {recipientInvoiceId && firmId ? (
        <InvoiceRecipientDialog
          open
          firmId={firmId}
          invoiceId={recipientInvoiceId}
          title={recipientMode === 'issue_statement' ? 'Issue billing statement' : 'Resend billing statement email'}
          confirmLabel={recipientMode === 'issue_statement' ? 'Issue & send' : 'Send'}
          onCancel={() => setRecipientInvoiceId(null)}
          onConfirm={async (ids) => {
            if (recipientMode === 'issue_statement') {
              await issueStatementWithRecipients(recipientInvoiceId, ids)
            } else {
              await resendStatementWithRecipients(recipientInvoiceId, ids)
            }
            setRecipientInvoiceId(null)
          }}
        />
      ) : null}
    </>
  )
}