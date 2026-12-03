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

const TABS = [
  { id: 'register', label: 'Invoice Register' },
  { id: 'drafts', label: 'Draft' },
  { id: 'issued', label: 'Issued' },
  { id: 'partial', label: 'Partially Paid' },
  { id: 'paid', label: 'Paid' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'void', label: 'Voided' },
]

const STATUS_CLASS: Record<string, string> = {
  draft: 'border-warning/40 bg-warning/10',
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
  const [tab, setTab] = useState('register')
  const [filters, setFilters] = useState<FinanceFiltersValue>(EMPTY_FINANCE_FILTERS)
  const [previewId, setPreviewId] = useState<string | null>(null)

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

  return (
    <>
      {empty ? (
        <Alert variant="info" className="mb-6">
          No client invoices yet. Create a draft from unbilled time and expenses on{' '}
          <Link to={`/app/${firmId}/billing`} className="font-medium text-slate-teal underline">
            Billing
          </Link>
          , then issue it here.
        </Alert>
      ) : null}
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
          { key: 'invoice_number', header: 'Invoice #', render: (r) => r.invoice_number ?? r.id.slice(0, 8) },
          { key: 'client_name', header: 'Client', render: (r) => r.client_name ?? '—' },
          { key: 'matter_label', header: 'Matter', render: (r) => r.matter_label ?? '—' },
          {
            key: 'status',
            header: 'Status',
            render: (r) => (
              <Badge className={STATUS_CLASS[isOverdue(r) ? 'overdue' : r.status] ?? ''}>
                {isOverdue(r) ? 'overdue' : r.status.replace('_', ' ')}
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
    </>
  )
}