import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Paperclip, Receipt } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/layout/empty-state'
import { useFirm } from '@/features/firms/firm-provider'
import { formatMoney } from '@/lib/money'
import { enrichMatterRowsWithClientCompany } from '@/features/matters/matter-options'
import { formatMatterBrief } from '@/lib/matter-label'
import { supabase } from '@/lib/supabase'
import {
  downloadExpenseReceipt,
  fetchExpenseAttachments,
} from '@/features/expenses/expense-receipt-api'

type PendingRow = {
  id: string
  matter_id: string
  expense_date: string
  vendor: string | null
  description: string
  amount: number
  currency: string
  billable: boolean
  receipt_reference: string | null
  created_at: string
  matters?: { reference_number: string; title: string; clientCompanyName: string } | null
}

export function ExpenseApprovalPanel({ firmId }: { firmId: string }) {
  const queryClient = useQueryClient()
  const { hasPermission, canAccessExpenseApproval } = useFirm()
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const pendingQuery = useQuery({
    queryKey: ['expense-approval-queue', firmId],
    enabled: hasPermission('expense.approve') && canAccessExpenseApproval,
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('expenses')
        .select(
          'id, matter_id, expense_date, vendor, description, amount, currency, billable, receipt_reference, created_at',
        )
        .eq('firm_id', firmId)
        .eq('status', 'submitted')
        .order('created_at', { ascending: true })
      if (qErr) throw qErr
      const raw = data ?? []
      const ids = [...new Set(raw.map((r) => r.matter_id))]
      const map = new Map<string, { reference_number: string; title: string; clientCompanyName: string }>()
      if (ids.length) {
        const { data: matters } = await supabase
          .from('matters')
          .select('id, reference_number, title, client_contact_id')
          .in('id', ids)
        const enriched = await enrichMatterRowsWithClientCompany(firmId, (matters ?? []) as {
          id: string
          reference_number: string
          title: string
          client_contact_id: string | null
        }[])
        for (const m of enriched) {
          map.set(m.id, {
            reference_number: m.reference_number,
            title: m.title,
            clientCompanyName: m.clientCompanyName,
          })
        }
      }
      return raw.map((r) => ({ ...r, matters: map.get(r.matter_id) ?? null })) as PendingRow[]
    },
  })

  const expenseIds = useMemo(() => (pendingQuery.data ?? []).map((r) => r.id), [pendingQuery.data])

  const attachmentsQuery = useQuery({
    queryKey: ['expense-attachments', firmId, expenseIds],
    enabled: expenseIds.length > 0,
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

  const review = async (id: string, approve: boolean) => {
    setError(null)
    setBusyId(id)
    const { error: rErr } = await supabase.rpc('review_expense', { p_firm_id: firmId, p_expense_id: id, p_approve: approve })
    setBusyId(null)
    if (rErr) setError(rErr.message)
    else {
      await queryClient.invalidateQueries({ queryKey: ['expense-approval-queue', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['expenses', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['expense-attachments', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['overview-dashboard', firmId] })
    }
  }

  if (!canAccessExpenseApproval) {
    return (
      <Alert variant="warning">
        Expense approval is limited to <strong>Managing Partner</strong> and <strong>Firm Administrator</strong> roles.
      </Alert>
    )
  }

  if (!hasPermission('expense.approve')) {
    return <Alert variant="warning">You do not have permission to approve expenses.</Alert>
  }

  const rows = pendingQuery.data ?? []

  return (
    <div className="workspace-full space-y-4">
      {error ? <Alert variant="error">{error}</Alert> : null}
      {pendingQuery.error ? <Alert variant="error">{(pendingQuery.error as Error).message}</Alert> : null}

      <div className="workflow-pipeline flex w-full items-center rounded-[var(--radius-panel)] border border-dashed border-border/90 bg-surface/60 px-4 py-3">
        <span className="workflow-pipeline__step text-muted">Submitted</span>
        <ArrowRight className="h-3 w-3 shrink-0 text-muted-gold" aria-hidden />
        <span className="workflow-pipeline__step font-medium text-midnight-navy">Your review</span>
        <ArrowRight className="h-3 w-3 shrink-0 text-muted-gold" aria-hidden />
        <span className="workflow-pipeline__step">Approved → billing</span>
        <Link
          to={`/app/${firmId}/expenses`}
          className="ml-auto text-xs font-medium text-slate-teal hover:underline"
        >
          Full expense register
        </Link>
      </div>

      <section className="ledger-frame min-h-[280px]">
        <div className="ledger-frame__bar">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-muted-gold" aria-hidden />
            <span className="font-display text-base font-semibold tracking-tight">Pending approval</span>
          </div>
          <span className="text-xs text-white/70">{rows.length} waiting</span>
        </div>

        {pendingQuery.isLoading ? (
          <p className="p-8 text-sm text-muted">Loading queue…</p>
        ) : !rows.length ? (
          <div className="border-t border-dashed border-border/60 bg-warm-ivory/30 p-10">
            <EmptyState
              icon={Receipt}
              title="Nothing to approve"
              description="When team members submit expenses from the register, they appear here for your decision."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Matter</th>
                  <th>Description</th>
                  <th>Receipts</th>
                  <th className="text-right">Amount</th>
                  <th className="text-right">Decision</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="bg-muted-gold/[0.04]">
                    <td className="whitespace-nowrap font-medium tabular-nums">{r.expense_date}</td>
                    <td className="max-w-xs text-sm">
                      <span className="font-medium text-slate-teal">{formatMatterBrief(r.matters)}</span>
                    </td>
                    <td>
                      <span className="text-midnight-navy">{r.description}</span>
                      {r.vendor ? <span className="block text-xs text-muted">{r.vendor}</span> : null}
                      {r.receipt_reference ? (
                        <span className="block text-xs text-muted">Receipt no. {r.receipt_reference}</span>
                      ) : null}
                      {!r.billable ? (
                        <Badge className="mt-1 border-border bg-warm-ivory text-muted">Internal</Badge>
                      ) : null}
                    </td>
                    <td>
                      {(attachmentsByExpense.get(r.id) ?? []).length ? (
                        <ul className="space-y-0.5">
                          {(attachmentsByExpense.get(r.id) ?? []).map((a) => (
                            <li key={a.id}>
                              <button
                                type="button"
                                className="inline-flex max-w-[12rem] items-center gap-1 truncate text-xs font-medium text-slate-teal hover:underline"
                                onClick={() => void downloadExpenseReceipt(a.storage_path, a.file_name)}
                              >
                                <Paperclip className="h-3 w-3 shrink-0" aria-hidden />
                                {a.file_name}
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      )}
                    </td>
                    <td className="text-right text-base font-semibold tabular-nums">
                      {formatMoney(Number(r.amount), r.currency)}
                    </td>
                    <td className="text-right">
                      <div className="flex flex-wrap justify-end gap-1">
                        <Button
                          type="button"
                          size="sm"
                          loading={busyId === r.id}
                          onClick={() => void review(r.id, true)}
                        >
                          Approve
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busyId === r.id}
                          onClick={() => void review(r.id, false)}
                        >
                          Reject
                        </Button>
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
  )
}