import { type ChangeEvent, type ReactNode, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Paperclip, Receipt, Plus, Trash2, X } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { EmptyState } from '@/components/layout/empty-state'
import { CurrencySelect } from '@/components/ui/currency-select'
import { CurrencyFilter } from '@/components/ui/currency-filter'
import { useFirm } from '@/features/firms/firm-provider'
import { normalizeCurrencyCode } from '@/lib/currencies'
import { sumInCurrency, uniqueCurrencyCodes } from '@/lib/currency-aggregate'
import { formatMoney } from '@/lib/money'
import { formatUserError } from '@/lib/user-messages'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import { MatterSelect } from '@/components/ui/matter-select'
import {
  expenseApprovalStatusLabel,
  expenseBillingStatusLabel,
} from '@/features/expenses/expense-billing-status'
import {
  canAutoApproveExpensesOnCreate,
  canDeleteExpenseRow,
  canReviewSubmittedExpenses,
} from '@/features/expenses/expense-workflow-access'
import { enrichMatterRowsWithClientCompany, fetchMatterOptions } from '@/features/matters/matter-options'
import { formatMatterBrief } from '@/lib/matter-label'
import {
  downloadExpenseReceipt,
  expenseReceiptAcceptAttr,
  fetchExpenseAttachments,
  uploadExpenseReceipt,
  validateExpenseReceiptFile,
} from '@/features/expenses/expense-receipt-api'

type ExpenseStatus = 'draft' | 'submitted' | 'approved' | 'rejected'
type FilterKey = 'all' | 'pending' | 'ready' | 'paid'

type ExpenseRow = {
  id: string
  matter_id: string
  expense_date: string
  vendor: string | null
  description: string
  amount: number
  currency: string
  billable: boolean
  status: ExpenseStatus
  paid_on: string | null
  invoice_line_id: string | null
  receipt_reference: string | null
  matters?: { reference_number: string; title: string; clientCompanyName?: string } | null
  category_id: string | null
  invoice_status?: string | null
  categoryName?: string | null
}

const FILTER_OPTIONS: { value: FilterKey; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'In review' },
  { value: 'ready', label: 'Ready to bill' },
  { value: 'paid', label: 'Paid out' },
]

export function ExpensesPanel({ firmId, matterId }: { firmId: string; matterId?: string }) {
  const queryClient = useQueryClient()
  const { hasPermission, firm, roleCodes } = useFirm()

  const activeMembersQuery = useQuery({
    queryKey: ['firm-active-member-count', firmId],
    enabled: hasPermission('expense.read'),
    queryFn: async () => {
      const { count, error: qErr } = await supabase
        .from('firm_memberships')
        .select('id', { count: 'exact', head: true })
        .eq('firm_id', firmId)
        .eq('status', 'active')
      if (qErr) throw qErr
      return count ?? 0
    },
  })

  const autoApproveOnCreate = canAutoApproveExpensesOnCreate(roleCodes, activeMembersQuery.data ?? 0)
  const defaultCurrency = normalizeCurrencyCode(firm?.default_currency)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState<FilterKey>('all')
  const [currencyFilter, setCurrencyFilter] = useState(defaultCurrency)
  const [receiptFiles, setReceiptFiles] = useState<File[]>([])
  const draftReceiptInputRef = useRef<HTMLInputElement>(null)
  const [draftAttachExpenseId, setDraftAttachExpenseId] = useState<string | null>(null)
  const [form, setForm] = useState(() => ({
    matter_id: matterId ?? '',
    category_id: '',
    vendor: '',
    description: '',
    amount: '',
    expense_date: new Date().toISOString().slice(0, 10),
    billable: true,
    currency: defaultCurrency,
    receipt_reference: '',
  }))

  const categoriesQuery = useQuery({
    queryKey: ['expense-categories', firmId],
    enabled: hasPermission('expense.read'),
    queryFn: async () => {
      const { data, error: qErr } = await supabase.from('expense_categories').select('id, name').eq('firm_id', firmId).order('name')
      if (qErr) throw qErr
      return data ?? []
    },
  })

  const mattersQuery = useQuery({
    queryKey: ['expense-matter-options', firmId],
    enabled: hasPermission('expense.create') && !matterId,
    queryFn: () => fetchMatterOptions(firmId, 200),
  })

  const expensesQuery = useQuery({
    queryKey: ['expenses', firmId, matterId],
    enabled: hasPermission('expense.read'),
    queryFn: async () => {
      let q = supabase
        .from('expenses')
        .select(
          'id, matter_id, category_id, expense_date, vendor, description, amount, currency, billable, status, paid_on, invoice_line_id, receipt_reference',
        )
        .eq('firm_id', firmId)
        .order('expense_date', { ascending: false })
        .limit(200)
      if (matterId) q = q.eq('matter_id', matterId)
      const { data, error: qErr } = await q
      if (qErr) throw qErr
      const raw = data ?? []
      const ids = [...new Set(raw.map((r) => r.matter_id))]
      const map = new Map<string, { reference_number: string; title: string; clientCompanyName: string }>()
      if (ids.length) {
        const { data: matters } = await supabase
          .from('matters')
          .select('id, reference_number, title, client_contact_id')
          .in('id', ids)
        const enriched = await enrichMatterRowsWithClientCompany(
          firmId,
          (matters ?? []) as { id: string; reference_number: string; title: string; client_contact_id: string | null }[],
        )
        for (const m of enriched) {
          map.set(m.id, {
            reference_number: m.reference_number,
            title: m.title,
            clientCompanyName: m.clientCompanyName,
          })
        }
      }
      const lineIds = [...new Set(raw.map((r) => r.invoice_line_id).filter(Boolean))] as string[]
      const invoiceStatusByLine = new Map<string, string>()
      if (lineIds.length) {
        const { data: lines } = await supabase
          .from('invoice_lines')
          .select('id, invoices(status)')
          .in('id', lineIds)
        for (const line of lines ?? []) {
          const inv = line.invoices as { status?: string } | { status?: string }[] | null
          const status = Array.isArray(inv) ? inv[0]?.status : inv?.status
          if (status) invoiceStatusByLine.set(line.id, status)
        }
      }
      const catIds = [...new Set(raw.map((r) => r.category_id).filter(Boolean))] as string[]
      const catMap = new Map<string, string>()
      if (catIds.length) {
        const { data: cats } = await supabase.from('expense_categories').select('id, name').in('id', catIds)
        for (const c of cats ?? []) catMap.set(c.id, c.name)
      }
      return raw.map((r) => ({
        ...r,
        matters: map.get(r.matter_id) ?? null,
        invoice_status: r.invoice_line_id ? (invoiceStatusByLine.get(r.invoice_line_id) ?? null) : null,
        categoryName: r.category_id ? (catMap.get(r.category_id) ?? null) : null,
      })) as ExpenseRow[]
    },
  })

  const expenseIds = useMemo(() => (expensesQuery.data ?? []).map((r) => r.id), [expensesQuery.data])

  const attachmentsQuery = useQuery({
    queryKey: ['expense-attachments', firmId, expenseIds],
    enabled: hasPermission('expense.read') && expenseIds.length > 0,
    queryFn: () => fetchExpenseAttachments(firmId, expenseIds),
  })

  const attachmentsByExpense = useMemo(() => {
    const map = new Map<string, Awaited<ReturnType<typeof fetchExpenseAttachments>>>()
    for (const row of attachmentsQuery.data ?? []) {
      const list = map.get(row.expense_id) ?? []
      list.push(row)
      map.set(row.expense_id, list)
    }
    return map
  }, [attachmentsQuery.data])

  const createExpense = async () => {
    const mid = matterId ?? form.matter_id
    const amount = Number(form.amount)
    if (!mid) {
      setError('Select a matter.')
      return
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid amount.')
      return
    }
    if (!form.description.trim()) {
      setError('Description is required.')
      return
    }
    for (const file of receiptFiles) {
      const issue = validateExpenseReceiptFile(file)
      if (issue) {
        setError(issue)
        return
      }
    }

    setBusy(true)
    setError(null)
    const { data: expenseId, error: cErr } = await supabase.rpc('create_expense', {
      p_firm_id: firmId,
      p_matter_id: mid,
      p_description: form.description.trim(),
      p_amount: amount,
      p_expense_date: form.expense_date,
      p_vendor: form.vendor.trim() || undefined,
      p_category_id: form.category_id || undefined,
      p_billable: form.billable,
      p_currency: normalizeCurrencyCode(form.currency),
      p_receipt_reference: form.receipt_reference.trim() || undefined,
    })
    if (cErr) {
      setBusy(false)
      setError(formatUserError(cErr, 'Could not save this expense.'))
      return
    }

    const id = expenseId as string | null
    if (id && receiptFiles.length) {
      try {
        for (const file of receiptFiles) {
          await uploadExpenseReceipt({ firmId, expenseId: id, file })
        }
      } catch (e) {
        setBusy(false)
        setError(formatUserError(e, 'Expense saved but a receipt could not be attached.'))
        await queryClient.invalidateQueries({ queryKey: ['expenses', firmId] })
        await queryClient.invalidateQueries({ queryKey: ['expense-attachments', firmId] })
        return
      }
    }

    setBusy(false)
    setForm((s) => ({ ...s, vendor: '', description: '', amount: '', receipt_reference: '' }))
    setReceiptFiles([])
    await queryClient.invalidateQueries({ queryKey: ['expenses', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['expense-attachments', firmId] })
  }

  const attachReceiptToDraft = async (expenseId: string, file: File) => {
    const issue = validateExpenseReceiptFile(file)
    if (issue) {
      setError(issue)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await uploadExpenseReceipt({ firmId, expenseId, file })
      await queryClient.invalidateQueries({ queryKey: ['expense-attachments', firmId] })
    } catch (e) {
      setError(formatUserError(e, 'Could not attach receipt.'))
    } finally {
      setBusy(false)
    }
  }

  const onNewReceiptFiles = (files: FileList | null) => {
    if (!files?.length) return
    const next: File[] = []
    for (const file of files) {
      const issue = validateExpenseReceiptFile(file)
      if (issue) {
        setError(issue)
        continue
      }
      next.push(file)
    }
    if (next.length) setReceiptFiles((prev) => [...prev, ...next])
  }

  const onDraftReceiptPicked = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    const expenseId = draftAttachExpenseId
    setDraftAttachExpenseId(null)
    if (!file || !expenseId) return
    await attachReceiptToDraft(expenseId, file)
  }

  const submit = async (id: string) => {
    setError(null)
    const { error: sErr } = await supabase.rpc('submit_expense', { p_firm_id: firmId, p_expense_id: id })
    if (sErr) setError(sErr.message)
    else await queryClient.invalidateQueries({ queryKey: ['expenses', firmId] })
  }

  const review = async (id: string, approve: boolean) => {
    setError(null)
    const { error: rErr } = await supabase.rpc('review_expense', { p_firm_id: firmId, p_expense_id: id, p_approve: approve })
    if (rErr) setError(rErr.message)
    else await queryClient.invalidateQueries({ queryKey: ['expenses', firmId] })
  }

  const removeExpense = async (id: string) => {
    if (!window.confirm('Delete this expense? This cannot be undone.')) return
    setError(null)
    const { error: dErr } = await supabase.rpc('delete_expense', { p_firm_id: firmId, p_expense_id: id })
    if (dErr) setError(formatUserError(dErr, 'Could not delete this expense.'))
    else {
      await queryClient.invalidateQueries({ queryKey: ['expenses', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['expense-attachments', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['unbilled-expenses', firmId] })
    }
  }

  const markPaid = async (id: string) => {
    setError(null)
    const { error: pErr } = await supabase.rpc('mark_expense_paid', { p_firm_id: firmId, p_expense_id: id })
    if (pErr) setError(pErr.message)
    else {
      await queryClient.invalidateQueries({ queryKey: ['expenses', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['cashbook', firmId] })
    }
  }

  const stats = useMemo(() => {
    const rows = expensesQuery.data ?? []
    const currency = normalizeCurrencyCode(currencyFilter)
    const inCurrency = rows.filter((r) => normalizeCurrencyCode(r.currency) === currency)
    const pending = inCurrency.filter((r) => r.status === 'submitted').length
    const approvedUnbilled = sumInCurrency(
      inCurrency.filter((r) => r.billable && r.status === 'approved' && !r.invoice_line_id),
      currency,
      (r) => Number(r.amount),
      (r) => r.currency,
    )
    const paid = sumInCurrency(inCurrency.filter((r) => r.paid_on), currency, (r) => Number(r.amount), (r) => r.currency)
    return {
      currency,
      pending,
      approvedUnbilled,
      paid,
      count: inCurrency.length,
      currencies: uniqueCurrencyCodes(rows, (r) => r.currency),
    }
  }, [expensesQuery.data, currencyFilter])

  const filteredRows = useMemo(() => {
    const rows = expensesQuery.data ?? []
    switch (filter) {
      case 'pending':
        return rows.filter((r) => r.status === 'submitted' || r.status === 'draft')
      case 'ready':
        return rows.filter((r) => r.billable && r.status === 'approved' && !r.invoice_line_id)
      case 'paid':
        return rows.filter((r) => Boolean(r.paid_on))
      default:
        return rows
    }
  }, [expensesQuery.data, filter])

  const rows = expensesQuery.data ?? []

  if (!hasPermission('expense.read')) {
    return <Alert variant="warning">You do not have permission to view expenses.</Alert>
  }

  return (
    <div className="workspace-full">
      {error ? <Alert variant="error">{error}</Alert> : null}
      {expensesQuery.error ? (
        <Alert variant="error">
          {(expensesQuery.error as Error).message.includes('schema')
            ? 'Apply migration 20251201000001_phase6_expenses_cashbook.sql.'
            : (expensesQuery.error as Error).message}
        </Alert>
      ) : null}
      {attachmentsQuery.error ? (
        <Alert variant="error">{formatExpenseAttachmentsError(attachmentsQuery.error as Error)}</Alert>
      ) : null}

      <div className="workflow-pipeline flex w-full items-center rounded-[var(--radius-panel)] border border-dashed border-border/90 bg-surface/60 px-4 py-3">
        {autoApproveOnCreate ? (
          <>
            <span className="workflow-pipeline__step">Record</span>
            <ArrowRight className="h-3 w-3 shrink-0 text-muted-gold" aria-hidden />
            <span className="workflow-pipeline__step">Ready to bill</span>
          </>
        ) : (
          <>
            <span className="workflow-pipeline__step">Draft</span>
            <ArrowRight className="h-3 w-3 shrink-0 text-muted-gold" aria-hidden />
            <span className="workflow-pipeline__step">Submit</span>
            <ArrowRight className="h-3 w-3 shrink-0 text-muted-gold" aria-hidden />
            <span className="workflow-pipeline__step">Approve</span>
          </>
        )}
        <ArrowRight className="h-3 w-3 shrink-0 text-muted-gold" aria-hidden />
        <span className="workflow-pipeline__step">Pay &amp; invoice</span>
        <span className="ml-auto hidden text-muted sm:inline">
          {autoApproveOnCreate
            ? 'Billable items appear on Billing and manual billing'
            : 'Approved billable items join draft invoices with time'}
        </span>
      </div>

      <CurrencyFilter
        value={currencyFilter}
        currencies={stats.currencies}
        firmDefault={defaultCurrency}
        onChange={setCurrencyFilter}
        className="mb-3"
      />

      <div className="metric-ribbon">
        <MetricCell label="In review" value={String(stats.pending)} />
        <MetricCell label="Ready to invoice" value={formatMoney(stats.approvedUnbilled, stats.currency)} highlight />
        <MetricCell label="Disbursed (listed)" value={formatMoney(stats.paid, stats.currency)} />
        <MetricCell label="Total entries" value={String(stats.count)} sub="Visible to your access" />
      </div>

      <div className={cn('grid gap-6', hasPermission('expense.create') ? 'xl:grid-cols-[minmax(280px,340px)_1fr]' : 'grid-cols-1')}>
        {hasPermission('expense.create') ? (
          <aside className="composer-aside order-2 xl:order-1">
            <div className="mb-4 flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted-gold/20 text-muted-gold">
                <Receipt className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-lg font-semibold text-midnight-navy">New expense</h2>
                <p className="text-xs text-muted">
                  {autoApproveOnCreate
                    ? 'Saved as approved — ready for billing (no approval step).'
                    : 'Save as draft — submit when ready for approval.'}
                </p>
              </div>
            </div>

            <FormSection title="Matter &amp; narrative">
              {!matterId ? (
                <Field label="Matter">
                  <MatterSelect
                    matters={mattersQuery.data ?? []}
                    value={form.matter_id}
                    onChange={(id) => setForm((s) => ({ ...s, matter_id: id }))}
                  />
                </Field>
              ) : null}
              <Field label="Expense title">
                <Input
                  placeholder="e.g. Court filing fee"
                  value={form.description}
                  onChange={(e) => setForm((s) => ({ ...s, description: e.target.value }))}
                />
              </Field>
              {!matterId && form.matter_id ? (
                <p className="text-xs text-muted">
                  Client:{' '}
                  <span className="font-medium text-midnight-navy">
                    {(mattersQuery.data ?? []).find((m) => m.id === form.matter_id)?.clientCompanyName || '—'}
                  </span>
                </p>
              ) : null}
              <Field label="Vendor (optional)">
                <Input value={form.vendor} onChange={(e) => setForm((s) => ({ ...s, vendor: e.target.value }))} />
              </Field>
            </FormSection>

            <FormSection title="Amounts" className="mt-4">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Currency" className="col-span-2 sm:col-span-1">
                  <CurrencySelect
                    value={form.currency}
                    onChange={(code) => setForm((s) => ({ ...s, currency: code }))}
                    showSearch={false}
                  />
                </Field>
                <Field label="Amount">
                  <Input
                    type="number"
                    min="0.01"
                    step="0.01"
                    className="font-semibold tabular-nums"
                    value={form.amount}
                    onChange={(e) => setForm((s) => ({ ...s, amount: e.target.value }))}
                  />
                </Field>
                <Field label="Date">
                  <Input type="date" value={form.expense_date} onChange={(e) => setForm((s) => ({ ...s, expense_date: e.target.value }))} />
                </Field>
              </div>
              <Field label="Category">
                <Select value={form.category_id} onChange={(e) => setForm((s) => ({ ...s, category_id: e.target.value }))}>
                  <option value="">Uncategorized</option>
                  {(categoriesQuery.data ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </FormSection>

            <FormSection title="Receipt" className="mt-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Receipt / OR no.">
                  <Input
                    placeholder="e.g. OR-12345"
                    value={form.receipt_reference}
                    onChange={(e) => setForm((s) => ({ ...s, receipt_reference: e.target.value }))}
                  />
                  <p className="mt-1 text-[10px] text-muted">Number printed on the vendor receipt.</p>
                </Field>
                <Field label="Attach file">
                  <label className="flex h-full min-h-[4.5rem] cursor-pointer flex-col justify-center gap-1 rounded-lg border border-dashed border-border/80 bg-warm-ivory/20 px-3 py-2 text-sm hover:border-slate-teal/40">
                    <span className="flex items-center gap-2 text-midnight-navy">
                      <Paperclip className="h-4 w-4 shrink-0 text-muted-gold" aria-hidden />
                      PDF or image · 10 MB
                    </span>
                    <input
                      type="file"
                      className="sr-only"
                      accept={expenseReceiptAcceptAttr()}
                      multiple
                      onChange={(e) => {
                        onNewReceiptFiles(e.target.files)
                        e.target.value = ''
                      }}
                    />
                  </label>
                </Field>
              </div>
              {receiptFiles.length ? (
                <ul className="space-y-1.5">
                  {receiptFiles.map((file, idx) => (
                    <li
                      key={`${file.name}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-surface/80 px-2 py-1.5 text-xs"
                    >
                      <span className="truncate text-midnight-navy">{file.name}</span>
                      <button
                        type="button"
                        className="shrink-0 text-muted hover:text-destructive"
                        aria-label={`Remove ${file.name}`}
                        onClick={() => setReceiptFiles((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </FormSection>

            <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-surface/80 px-3 py-2.5">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-midnight-navy">
                <input
                  type="checkbox"
                  className="size-4 accent-midnight-navy"
                  checked={form.billable}
                  onChange={(e) => setForm((s) => ({ ...s, billable: e.target.checked }))}
                />
                Billable to client
              </label>
              <Button type="button" size="sm" loading={busy} onClick={() => void createExpense()}>
                <Plus className="h-4 w-4" /> {autoApproveOnCreate ? 'Save expense' : 'Save draft'}
              </Button>
            </div>
          </aside>
        ) : null}

        <section className="ledger-frame order-1 min-h-[320px] xl:order-2">
          <div className="ledger-frame__bar">
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-muted-gold" aria-hidden />
              <span className="font-display text-base font-semibold tracking-tight">Expense register</span>
            </div>
            <span className="text-xs text-white/70">{filteredRows.length} shown</span>
          </div>
          <div className="ledger-toolbar">
            <SegmentedControl options={FILTER_OPTIONS} value={filter} onChange={setFilter} />
            <span className="hidden text-xs text-muted sm:inline">Open receipts from the description column</span>
          </div>

          <input
            ref={draftReceiptInputRef}
            type="file"
            className="sr-only"
            accept={expenseReceiptAcceptAttr()}
            onChange={(e) => void onDraftReceiptPicked(e)}
          />

          {expensesQuery.isLoading ? (
            <p className="p-8 text-sm text-muted">Loading…</p>
          ) : !filteredRows.length ? (
            <div className="border-t border-dashed border-border/60 bg-warm-ivory/30 p-10">
              <EmptyState
                icon={Receipt}
                title={rows.length ? 'No expenses in this view' : 'No expenses yet'}
                description={
                  rows.length
                    ? 'Try another filter or record a new expense.'
                    : 'Record filing fees, travel and other matter costs.'
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    {!matterId ? <th>Matter</th> : null}
                    <th>Description</th>
                    <th>Approval</th>
                    <th>Billing status</th>
                    <th className="text-right">Amount</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((r) => (
                    <tr key={r.id} className={r.status === 'submitted' ? 'bg-muted-gold/[0.04]' : undefined}>
                      <td className="whitespace-nowrap font-medium tabular-nums text-midnight-navy">{r.expense_date}</td>
                      {!matterId ? (
                        <td>
                          <span className="font-medium text-slate-teal">{formatMatterBrief(r.matters)}</span>
                        </td>
                      ) : null}
                      <td>
                        <span className="text-midnight-navy">{r.description}</span>
                        {r.vendor ? <span className="block text-xs text-muted">{r.vendor}</span> : null}
                        {r.receipt_reference ? (
                          <span className="block text-xs text-muted">Receipt no. {r.receipt_reference}</span>
                        ) : null}
                        {!r.billable ? <span className="mt-0.5 block text-[10px] uppercase tracking-wide text-muted">Internal</span> : null}
                        {(attachmentsByExpense.get(r.id) ?? []).length ? (
                          <ul className="mt-1.5 space-y-0.5">
                            {(attachmentsByExpense.get(r.id) ?? []).map((a) => (
                              <li key={a.id}>
                                <button
                                  type="button"
                                  className="inline-flex max-w-full items-center gap-1 truncate text-xs font-medium text-slate-teal hover:underline"
                                  onClick={() => void downloadExpenseReceipt(a.storage_path, a.file_name)}
                                >
                                  <Paperclip className="h-3 w-3 shrink-0" aria-hidden />
                                  {a.file_name}
                                </button>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </td>
                      <td>
                        <div className="flex flex-col items-start gap-1">
                          <Badge className={statusClass(r.status)}>{expenseApprovalStatusLabel(r.status)}</Badge>
                          {r.paid_on ? <span className="text-xs text-muted">Paid {r.paid_on}</span> : null}
                        </div>
                      </td>
                      <td className="text-sm text-muted">
                        {expenseBillingStatusLabel({
                          billable: r.billable,
                          status: r.status,
                          invoice_line_id: r.invoice_line_id,
                          paid_on: r.paid_on,
                          invoice_status: r.invoice_status,
                        })}
                      </td>
                      <td className="text-right text-base font-semibold tabular-nums">{formatMoney(Number(r.amount), r.currency)}</td>
                      <td className="text-right">
                        <div className="flex flex-wrap justify-end gap-1">
                          {r.status === 'draft' && hasPermission('expense.create') ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setDraftAttachExpenseId(r.id)
                                draftReceiptInputRef.current?.click()
                              }}
                            >
                              <Paperclip className="h-3.5 w-3.5" /> Receipt
                            </Button>
                          ) : null}
                          {r.status === 'draft' && hasPermission('expense.submit') ? (
                            <Button type="button" size="sm" variant="secondary" onClick={() => void submit(r.id)}>
                              Submit
                            </Button>
                          ) : null}
                          {r.status === 'submitted' && canReviewSubmittedExpenses(hasPermission, roleCodes) ? (
                            <>
                              <Button type="button" size="sm" onClick={() => void review(r.id, true)}>
                                Approve
                              </Button>
                              <Button type="button" size="sm" variant="ghost" onClick={() => void review(r.id, false)}>
                                Reject
                              </Button>
                            </>
                          ) : null}
                          {r.status === 'approved' && !r.paid_on && hasPermission('expense.pay') ? (
                            <Button type="button" size="sm" variant="secondary" onClick={() => void markPaid(r.id)}>
                              Mark paid
                            </Button>
                          ) : null}
                          {hasPermission('expense.create') && canDeleteExpenseRow({ status: r.status, invoiceLineId: r.invoice_line_id }) ? (
                            <Button type="button" size="sm" variant="ghost" onClick={() => void removeExpense(r.id)}>
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function formatExpenseAttachmentsError(err: Error): string {
  const m = err.message
  if (/does not exist|schema cache|PGRST205/i.test(m)) {
    return 'Receipt attachments need the latest database migration. Run: supabase db push --remote (includes 20261211100000_expense_receipt_attachments.sql).'
  }
  if (/permission denied/i.test(m)) {
    return 'Receipt attachments are missing database access. Run: supabase db push --remote (migration 20261218120000_expense_attachments_grants.sql).'
  }
  return m
}

function MetricCell({
  label,
  value,
  sub,
  highlight,
}: {
  label: string
  value: string
  sub?: string
  highlight?: boolean
}) {
  return (
    <div className={cn('metric-ribbon__cell', highlight && 'metric-ribbon__cell--highlight')}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-midnight-navy tabular-nums">{value}</p>
      {sub ? <p className="mt-0.5 text-[10px] text-muted">{sub}</p> : null}
    </div>
  )
}

function FormSection({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-3', className)}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-teal">{title}</p>
      {children}
    </div>
  )
}

function statusClass(status: ExpenseStatus) {
  switch (status) {
    case 'approved':
      return 'border-success/40 bg-success/10 text-success'
    case 'submitted':
      return 'border-warning/40 bg-warning/10 text-warning'
    case 'rejected':
      return 'bg-warm-ivory text-muted'
    default:
      return ''
  }
}

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <Label className="mb-1.5 block text-xs font-medium text-midnight-navy/80">{label}</Label>
      {children}
    </div>
  )
}