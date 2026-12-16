import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CurrencySelect } from '@/components/ui/currency-select'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { normalizeCurrencyCode } from '@/lib/currencies'
import { sumInCurrency } from '@/lib/currency-aggregate'
import { formatMoney } from '@/lib/money'
import { formatUserError } from '@/lib/user-messages'
import { issueBillingStatement } from '@/features/billing/billing-transaction-api'
import { supabase } from '@/lib/supabase'

type LineDraft = { key: string; description: string; quantity: string; unitPrice: string }

const PRESETS = [
  { label: 'Fixed-fee project', description: 'Professional fee — fixed fee engagement' },
  { label: 'Monthly retainer', description: 'Monthly retainer fee' },
  { label: 'Milestone', description: 'Milestone payment' },
  { label: 'Filing / other fee', description: 'Filing and administrative fees' },
]

let lineSeq = 0
const newLine = (description = ''): LineDraft => ({
  key: `l${++lineSeq}`,
  description,
  quantity: '1',
  unitPrice: '',
})

export function ManualBillingForm({
  firmId,
  defaultCurrency,
  onCreated,
}: {
  firmId: string
  defaultCurrency: string
  /** Called after the draft exists. issueNow=true opens the recipient picker. */
  onCreated: (invoiceId: string, issueNow: boolean) => void | Promise<void>
}) {
  const [matterId, setMatterId] = useState('')
  const [currency, setCurrency] = useState(defaultCurrency)
  const [dueDate, setDueDate] = useState('')
  const [notes, setNotes] = useState('')
  const [vat, setVat] = useState(false)
  const [lines, setLines] = useState<LineDraft[]>([newLine()])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [selectedExpenseIds, setSelectedExpenseIds] = useState<string[]>([])

  const mattersQuery = useQuery({
    queryKey: ['manual-billing-matters', firmId],
    queryFn: async () => {
      const { data: matters } = await supabase
        .from('matters')
        .select('id, reference_number, title, billing_currency, client_contact_id')
        .eq('firm_id', firmId)
        .order('reference_number', { ascending: false })
        .limit(300)
      const rows = matters ?? []
      const clientIds = [...new Set(rows.map((m) => m.client_contact_id).filter((x): x is string => Boolean(x)))]
      const names = new Map<string, { name: string; currency: string | null }>()
      if (clientIds.length) {
        const { data: contacts } = await supabase
          .from('contacts')
          .select('id, display_name, billing_currency')
          .in('id', clientIds)
        for (const c of contacts ?? []) names.set(c.id, { name: c.display_name, currency: c.billing_currency })
      }
      return rows.map((m) => ({
        ...m,
        client_name: m.client_contact_id ? (names.get(m.client_contact_id)?.name ?? null) : null,
        client_currency: m.client_contact_id ? (names.get(m.client_contact_id)?.currency ?? null) : null,
      }))
    },
  })

  useEffect(() => {
    if (!matterId) return
    const m = (mattersQuery.data ?? []).find((x) => x.id === matterId)
    const cur = m?.billing_currency ?? m?.client_currency
    if (cur) setCurrency(normalizeCurrencyCode(cur))
  }, [matterId, mattersQuery.data])

  const cur = normalizeCurrencyCode(currency)

  const unbilledExpensesQuery = useQuery({
    queryKey: ['unbilled-expenses-manual', firmId, matterId],
    enabled: Boolean(matterId),
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('expenses')
        .select('id, expense_date, vendor, description, amount, currency')
        .eq('firm_id', firmId)
        .eq('matter_id', matterId)
        .eq('billable', true)
        .eq('status', 'approved')
        .is('invoice_line_id', null)
        .order('expense_date', { ascending: true })
      if (qErr) throw qErr
      return data ?? []
    },
  })

  useEffect(() => {
    const rows = unbilledExpensesQuery.data ?? []
    setSelectedExpenseIds(
      rows.filter((e) => normalizeCurrencyCode(e.currency) === cur).map((e) => e.id),
    )
  }, [matterId, cur, unbilledExpensesQuery.data])

  const subtotal = useMemo(
    () =>
      lines.reduce((sum, l) => {
        const q = Number(l.quantity)
        const p = Number(l.unitPrice)
        return sum + (Number.isFinite(q) && Number.isFinite(p) ? Math.round(q * p * 100) / 100 : 0)
      }, 0),
    [lines],
  )

  const expenseSubtotal = useMemo(() => {
    const rows = unbilledExpensesQuery.data ?? []
    const selected = new Set(selectedExpenseIds)
    return sumInCurrency(
      rows.filter((e) => selected.has(e.id)),
      cur,
      (e) => Number(e.amount),
      (e) => e.currency,
    )
  }, [unbilledExpensesQuery.data, selectedExpenseIds, cur])

  const combinedSubtotal = subtotal + expenseSubtotal
  const taxPreview = vat ? Math.round(combinedSubtotal * 0.12 * 100) / 100 : 0
  const totalPreview = combinedSubtotal + taxPreview

  const toggleExpense = (id: string, checked: boolean) => {
    setSelectedExpenseIds((prev) => {
      if (checked) return prev.includes(id) ? prev : [...prev, id]
      return prev.filter((x) => x !== id)
    })
  }

  const updateLine = (key: string, patch: Partial<LineDraft>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  const applyPreset = (description: string) =>
    setLines((prev) => {
      const first = prev[0]
      if (prev.length === 1 && first && !first.description.trim()) return [{ ...first, description }]
      return [...prev, newLine(description)]
    })

  const submit = async () => {
    setError(null)
    setDone(null)
    if (!matterId) {
      setError('Select the matter (and client) to bill.')
      return
    }
    const payloadLines: { description: string; quantity: number; unit_price: number }[] = []
    for (const l of lines) {
      const desc = l.description.trim()
      const q = Number(l.quantity)
      const p = Number(l.unitPrice)
      if (!desc && !l.unitPrice) continue
      if (!desc || !Number.isFinite(q) || q <= 0 || !Number.isFinite(p) || p < 0) {
        setError('Each line needs a description, a quantity above 0, and a price.')
        return
      }
      payloadLines.push({ description: desc, quantity: q, unit_price: p })
    }
    if (!payloadLines.length && selectedExpenseIds.length === 0) {
      setError('Add at least one charge line or select billable expenses to include.')
      return
    }
    if (combinedSubtotal <= 0) {
      setError('Total amount must be greater than zero.')
      return
    }
    setBusy(true)
    const { data, error: cErr } = await supabase.rpc('create_draft_invoice_manual', {
      p_firm_id: firmId,
      p_matter_id: matterId,
      p_currency: cur,
      p_vat_included: vat,
      p_lines: payloadLines.length ? payloadLines : [],
      p_due_date: dueDate || null,
      p_notes: notes.trim() || null,
      p_expense_ids: selectedExpenseIds.length ? selectedExpenseIds : null,
    })
    setBusy(false)
    if (cErr || !data) {
      setError(formatUserError(cErr, 'Could not create the manual invoice.'))
      return
    }
    setLines([newLine()])
    setNotes('')
    setDueDate('')
    const invoiceId = String(data)
    try {
      const issued = await issueBillingStatement(firmId, invoiceId, dueDate || null, { notifyClient: false })
      const bs = issued.billing_statement_number
      setDone(
        bs
          ? `Billing statement ${bs} issued — Pending payment. Use Compose email on Billing to send the billing PDF to the client.`
          : 'Billing statement issued — Pending payment. Use Compose email on Billing to send the billing PDF to the client.',
      )
    } catch (e) {
      setError(formatUserError(e, 'Statement saved as draft but could not be issued. Use Issue billing statement on the list.'))
    }
    await onCreated(invoiceId, false)
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b border-border/60 bg-warm-ivory/30 py-4">
        <CardTitle className="text-base">Manual billing — fixed fee, retainer or custom charges</CardTitle>
        <p className="mt-1 text-xs text-muted">
          Not based on time entries. Type in exactly what you are charging the client.
        </p>
      </CardHeader>
      <CardContent className="space-y-5 p-4 lg:p-6">
        {error ? <Alert variant="error">{error}</Alert> : null}
        {done ? <Alert variant="success">{done}</Alert> : null}

        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <FieldLabel>Client / matter</FieldLabel>
            <Select value={matterId} onChange={(e) => setMatterId(e.target.value)}>
              <option value="">Select matter…</option>
              {(mattersQuery.data ?? []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.client_name ? `${m.client_name} — ` : ''}
                  {m.reference_number} · {m.title}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel>Currency</FieldLabel>
            <CurrencySelect value={currency} onChange={setCurrency} showSearch={false} />
          </div>
        </div>

        <div>
          <FieldLabel>Quick start</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <Button key={p.label} type="button" size="sm" variant="ghost" onClick={() => applyPreset(p.description)}>
                {p.label}
              </Button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <div className="hidden grid-cols-[1fr_6rem_9rem_8rem_2.5rem] gap-2 text-xs font-medium uppercase tracking-wide text-muted md:grid">
            <span>Description</span>
            <span>Qty</span>
            <span>Unit price</span>
            <span className="text-right">Amount</span>
            <span />
          </div>
          {lines.map((l, i) => {
            const amt = Math.round((Number(l.quantity) || 0) * (Number(l.unitPrice) || 0) * 100) / 100
            return (
              <div key={l.key} className="grid gap-2 md:grid-cols-[1fr_6rem_9rem_8rem_2.5rem] md:items-center">
                <Input
                  aria-label={`Line ${i + 1} description`}
                  placeholder="e.g. Monthly retainer — December 2026"
                  value={l.description}
                  onChange={(e) => updateLine(l.key, { description: e.target.value })}
                />
                <Input
                  aria-label={`Line ${i + 1} quantity`}
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={l.quantity}
                  onChange={(e) => updateLine(l.key, { quantity: e.target.value })}
                />
                <Input
                  aria-label={`Line ${i + 1} unit price`}
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={l.unitPrice}
                  onChange={(e) => updateLine(l.key, { unitPrice: e.target.value })}
                />
                <span className="text-right text-sm font-medium tabular-nums text-midnight-navy">
                  {formatMoney(amt, cur)}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label="Remove line"
                  disabled={lines.length === 1}
                  onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            )
          })}
          <Button type="button" size="sm" variant="secondary" onClick={() => setLines((prev) => [...prev, newLine()])}>
            <Plus className="h-4 w-4" /> Add line
          </Button>
        </div>

        {matterId ? (
          <div className="space-y-2 rounded-lg border border-border/70 bg-warm-ivory/25 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm font-medium text-midnight-navy">Billable expenses</p>
              <p className="text-xs text-muted">Approved, not yet on a statement · same currency as billing</p>
            </div>
            {unbilledExpensesQuery.isLoading ? (
              <p className="text-sm text-muted">Loading expenses…</p>
            ) : !(unbilledExpensesQuery.data ?? []).length ? (
              <p className="text-sm text-muted">No approved unbilled expenses for this matter.</p>
            ) : (
              <ul className="divide-y divide-border/60 rounded-md border border-border/60 bg-surface/80">
                {(unbilledExpensesQuery.data ?? []).map((e) => {
                  const expenseCur = normalizeCurrencyCode(e.currency)
                  const currencyMatch = expenseCur === cur
                  const checked = selectedExpenseIds.includes(e.id)
                  return (
                    <li key={e.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                      <label
                        className={`flex min-w-0 flex-1 cursor-pointer items-start gap-2 ${currencyMatch ? '' : 'opacity-60'}`}
                      >
                        <input
                          type="checkbox"
                          className="mt-0.5 size-4 accent-midnight-navy"
                          checked={checked && currencyMatch}
                          disabled={!currencyMatch}
                          onChange={(ev) => toggleExpense(e.id, ev.target.checked)}
                        />
                        <span className="min-w-0">
                          <span className="font-medium text-midnight-navy">{e.description}</span>
                          {e.vendor ? <span className="block text-xs text-muted">{e.vendor}</span> : null}
                          <span className="block text-xs text-muted">{e.expense_date}</span>
                          {!currencyMatch ? (
                            <span className="block text-xs text-amber-800/90">Currency {expenseCur} — switch billing currency to include</span>
                          ) : null}
                        </span>
                      </label>
                      <span className="shrink-0 font-semibold tabular-nums text-midnight-navy">
                        {formatMoney(Number(e.amount), expenseCur)}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-3">
          <div>
            <FieldLabel>Due date (optional)</FieldLabel>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            <p className="mt-1 text-xs text-muted">Defaults to 30 days after issue.</p>
          </div>
          <div className="lg:col-span-2">
            <FieldLabel>Notes (optional)</FieldLabel>
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Payment instructions, billing period, PO number…"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
          <label className="flex items-center gap-2 text-sm text-midnight-navy">
            <input
              type="checkbox"
              className="size-4 accent-midnight-navy"
              checked={vat}
              onChange={(e) => setVat(e.target.checked)}
            />
            Include 12% VAT
          </label>
          <div className="text-right text-sm text-muted">
            {expenseSubtotal > 0 ? (
              <p>
                Lines {formatMoney(subtotal, cur)} · Expenses {formatMoney(expenseSubtotal, cur)}
              </p>
            ) : null}
            <p>
              Subtotal{' '}
              <span className="text-lg font-semibold tabular-nums text-midnight-navy">
                {formatMoney(combinedSubtotal, cur)}
              </span>
            </p>
            {vat ? (
              <p className="text-xs">
                VAT {formatMoney(taxPreview, cur)} · Total{' '}
                <span className="font-semibold tabular-nums text-midnight-navy">{formatMoney(totalPreview, cur)}</span>
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" loading={busy} onClick={() => void submit()}>
            Generate billing statement
          </Button>
        </div>
        <p className="text-xs text-muted">
          Appears in Invoices as <strong>Pending</strong>. Record full payment on the invoice list, then use{' '}
          <strong>Issue invoice</strong> to send the formal invoice to the client.
        </p>
      </CardContent>
    </Card>
  )
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <Label className="mb-1.5 text-xs uppercase tracking-wide text-muted">{children}</Label>
}
