import { type ReactNode, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowUpRight, Banknote, PiggyBank, Plus, Scale } from 'lucide-react'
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

type CashbookKind = 'receipt' | 'disbursement' | 'adjustment'
type LedgerFilter = 'all' | 'receipt' | 'disbursement' | 'auto' | 'manual'

type CashbookRow = {
  id: string
  entry_date: string
  kind: CashbookKind
  amount: number
  currency: string
  description: string
  reference: string | null
  source_type: string | null
  matters?: { reference_number: string } | null
}

const KIND_LABEL: Record<CashbookKind, string> = {
  receipt: 'Receipt',
  disbursement: 'Disbursement',
  adjustment: 'Adjustment',
}

const FILTER_OPTIONS: { value: LedgerFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'receipt', label: 'In' },
  { value: 'disbursement', label: 'Out' },
  { value: 'auto', label: 'Auto-posted' },
  { value: 'manual', label: 'Manual' },
]

const KIND_OPTIONS: { value: CashbookKind; label: string; hint: string }[] = [
  { value: 'receipt', label: 'Receipt', hint: 'Money in' },
  { value: 'disbursement', label: 'Pay out', hint: 'Money out' },
  { value: 'adjustment', label: 'Adjust', hint: 'Correction' },
]

export function CashbookPanel({ firmId }: { firmId: string }) {
  const queryClient = useQueryClient()
  const { hasPermission, firm } = useFirm()
  const defaultCurrency = normalizeCurrencyCode(firm?.default_currency)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('all')
  const [currencyFilter, setCurrencyFilter] = useState(defaultCurrency)
  const [form, setForm] = useState(() => ({
    kind: 'receipt' as CashbookKind,
    amount: '',
    description: '',
    entry_date: new Date().toISOString().slice(0, 10),
    reference: '',
    matter_id: '',
    currency: defaultCurrency,
  }))

  const mattersQuery = useQuery({
    queryKey: ['cashbook-matter-options', firmId],
    enabled: hasPermission('cashbook.create'),
    queryFn: async () => {
      const { data } = await supabase.from('matters').select('id, reference_number').eq('firm_id', firmId).limit(100)
      return data ?? []
    },
  })

  const entriesQuery = useQuery({
    queryKey: ['cashbook', firmId],
    enabled: hasPermission('cashbook.read'),
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('cashbook_entries')
        .select('id, entry_date, kind, amount, currency, description, reference, source_type, matter_id')
        .eq('firm_id', firmId)
        .order('entry_date', { ascending: false })
        .limit(300)
      if (qErr) throw qErr
      const raw = data ?? []
      const ids = [...new Set(raw.map((r) => r.matter_id).filter(Boolean))] as string[]
      const map = new Map<string, { reference_number: string }>()
      if (ids.length) {
        const { data: matters } = await supabase.from('matters').select('id, reference_number').in('id', ids)
        for (const m of matters ?? []) map.set(m.id, m)
      }
      return raw.map((r) => ({
        ...r,
        matters: r.matter_id ? map.get(r.matter_id) ?? null : null,
      })) as CashbookRow[]
    },
  })

  const stats = useMemo(() => {
    const rows = entriesQuery.data ?? []
    const currency = normalizeCurrencyCode(currencyFilter)
    const inCurrency = rows.filter((r) => normalizeCurrencyCode(r.currency) === currency)
    const receipts = sumInCurrency(inCurrency.filter((r) => r.kind === 'receipt'), currency, (r) => Number(r.amount), (r) => r.currency)
    const disbursements = sumInCurrency(
      inCurrency.filter((r) => r.kind === 'disbursement'),
      currency,
      (r) => Number(r.amount),
      (r) => r.currency,
    )
    const net = receipts - disbursements
    const autoCount = inCurrency.filter((r) => r.source_type && r.source_type !== 'manual').length
    return {
      currency,
      receipts,
      disbursements,
      net,
      count: inCurrency.length,
      autoCount,
      currencies: uniqueCurrencyCodes(rows, (r) => r.currency),
    }
  }, [entriesQuery.data, currencyFilter])

  const filteredRows = useMemo(() => {
    const rows = entriesQuery.data ?? []
    return rows.filter((r) => {
      switch (ledgerFilter) {
        case 'receipt':
          return r.kind === 'receipt'
        case 'disbursement':
          return r.kind === 'disbursement'
        case 'auto':
          return Boolean(r.source_type && r.source_type !== 'manual')
        case 'manual':
          return !r.source_type || r.source_type === 'manual'
        default:
          return true
      }
    })
  }, [entriesQuery.data, ledgerFilter])

  const rows = entriesQuery.data ?? []

  const createManual = async () => {
    const amount = Number(form.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid amount.')
      return
    }
    if (!form.description.trim()) {
      setError('Description is required.')
      return
    }
    setBusy(true)
    setError(null)
    const { error: cErr } = await supabase.rpc('create_cashbook_entry', {
      p_firm_id: firmId,
      p_kind: form.kind,
      p_amount: amount,
      p_description: form.description.trim(),
      p_entry_date: form.entry_date,
      p_matter_id: form.matter_id || undefined,
      p_reference: form.reference.trim() || undefined,
      p_currency: normalizeCurrencyCode(form.currency),
    })
    setBusy(false)
    if (cErr) setError(formatUserError(cErr, 'Could not post this cashbook entry.'))
    else {
      setForm((s) => ({ ...s, amount: '', description: '', reference: '' }))
      await queryClient.invalidateQueries({ queryKey: ['cashbook', firmId] })
    }
  }

  if (!hasPermission('cashbook.read')) {
    return <Alert variant="warning">You do not have permission to view the cashbook.</Alert>
  }

  const canCreate = hasPermission('cashbook.create')

  return (
    <div className="workspace-full">
      {error ? <Alert variant="error">{error}</Alert> : null}
      {entriesQuery.error ? (
        <Alert variant="error">
          {(entriesQuery.error as Error).message.includes('schema')
            ? 'Apply migration 20251201000001_phase6_expenses_cashbook.sql.'
            : (entriesQuery.error as Error).message}
        </Alert>
      ) : null}

      <div className="flex flex-col gap-3 rounded-[var(--radius-panel)] border border-border/80 bg-surface px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3 text-sm text-midnight-navy">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-1 text-xs font-medium text-success">
            <ArrowDownLeft className="h-3.5 w-3.5" /> Invoice payments auto-post
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-warning/10 px-2.5 py-1 text-xs font-medium text-warning">
            <ArrowUpRight className="h-3.5 w-3.5" /> Paid expenses auto-post
          </span>
        </div>
        <p className="text-xs text-muted">
          <Scale className="mr-1 inline h-3.5 w-3.5" aria-hidden />
          Trust funds excluded · Issuing an invoice does not record cash
        </p>
      </div>

      <CurrencyFilter
        value={currencyFilter}
        currencies={stats.currencies}
        firmDefault={defaultCurrency}
        onChange={setCurrencyFilter}
        className="mb-3"
      />

      <div className="metric-ribbon sm:grid-cols-2 xl:grid-cols-4">
        <MetricCell label="Cash in" value={formatMoney(stats.receipts, stats.currency)} icon={ArrowDownLeft} tone="in" />
        <MetricCell label="Cash out" value={formatMoney(stats.disbursements, stats.currency)} icon={ArrowUpRight} tone="out" />
        <MetricCell label="Net (listed)" value={formatMoney(stats.net, stats.currency)} highlight icon={Banknote} />
        <MetricCell label="Movements" value={String(stats.count)} sub={`${stats.autoCount} auto-posted`} />
      </div>

      <div className={cn('grid gap-6', canCreate ? 'xl:grid-cols-[minmax(280px,320px)_1fr]' : 'grid-cols-1')}>
        {canCreate ? (
          <aside className="composer-aside composer-aside--cashbook order-2 xl:order-1">
            <div className="mb-4 flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-midnight-navy/10 text-midnight-navy">
                <PiggyBank className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-lg font-semibold text-midnight-navy">Post manually</h2>
                <p className="text-xs text-muted">Use when cash moved outside billing or expense flows.</p>
              </div>
            </div>

            <FormSection title="Movement type">
              <div className="kind-pill-group" role="group" aria-label="Entry type">
                {KIND_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={cn('kind-pill', form.kind === opt.value && 'kind-pill--active')}
                    onClick={() => setForm((s) => ({ ...s, kind: opt.value }))}
                  >
                    <span className="block">{opt.label}</span>
                    <span className="mt-0.5 block text-[10px] font-normal text-muted">{opt.hint}</span>
                  </button>
                ))}
              </div>
            </FormSection>

            <FormSection title="Details" className="mt-4">
              <Field label="Description">
                <Input
                  placeholder="e.g. Office supplies from petty cash"
                  value={form.description}
                  onChange={(e) => setForm((s) => ({ ...s, description: e.target.value }))}
                />
              </Field>
              <Field label="Reference (optional)">
                <Input
                  placeholder="Check #, transfer ID…"
                  value={form.reference}
                  onChange={(e) => setForm((s) => ({ ...s, reference: e.target.value }))}
                />
              </Field>
              <Field label="Link to matter (optional)">
                <Select value={form.matter_id} onChange={(e) => setForm((s) => ({ ...s, matter_id: e.target.value }))}>
                  <option value="">Firm-wide</option>
                  {(mattersQuery.data ?? []).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.reference_number}
                    </option>
                  ))}
                </Select>
              </Field>
            </FormSection>

            <FormSection title="Amount & date" className="mt-4">
              <Field label="Currency">
                <CurrencySelect
                  value={form.currency}
                  onChange={(code) => setForm((s) => ({ ...s, currency: code }))}
                  showSearch={false}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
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
                  <Input type="date" value={form.entry_date} onChange={(e) => setForm((s) => ({ ...s, entry_date: e.target.value }))} />
                </Field>
              </div>
            </FormSection>

            <Button type="button" className="mt-5 w-full" loading={busy} onClick={() => void createManual()}>
              <Plus className="h-4 w-4" /> Post to cashbook
            </Button>
          </aside>
        ) : null}

        <section className="ledger-frame order-1 min-h-[320px] xl:order-2">
          <div className="ledger-frame__bar">
            <div className="flex items-center gap-2">
              <PiggyBank className="h-4 w-4 text-muted-gold" aria-hidden />
              <span className="font-display text-base font-semibold tracking-tight">Operating cash ledger</span>
            </div>
            <span className="text-xs text-white/70">{filteredRows.length} entries</span>
          </div>
          <div className="ledger-toolbar">
            <SegmentedControl options={FILTER_OPTIONS} value={ledgerFilter} onChange={setLedgerFilter} />
            <span className="hidden text-xs text-muted sm:inline">Newest first · up to 300 rows</span>
          </div>

          {entriesQuery.isLoading ? (
            <p className="p-8 text-sm text-muted">Loading…</p>
          ) : !filteredRows.length ? (
            <div className="border-t border-dashed border-border/60 bg-warm-ivory/30 p-10">
              <EmptyState
                icon={PiggyBank}
                title={rows.length ? 'Nothing in this view' : 'No cash movements yet'}
                description={
                  rows.length
                    ? 'Switch filters or post a manual entry.'
                    : 'Record a payment on billing or mark an expense paid — entries appear here automatically.'
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th>Description</th>
                    <th>Matter</th>
                    <th>Source</th>
                    <th className="text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((r) => (
                    <tr
                      key={r.id}
                      className={cn(
                        r.kind === 'receipt' && 'bg-success/[0.03]',
                        r.kind === 'disbursement' && 'bg-warning/[0.03]',
                      )}
                    >
                      <td className="whitespace-nowrap font-medium tabular-nums">{r.entry_date}</td>
                      <td>
                        <Badge className={kindBadgeClass(r.kind)}>{KIND_LABEL[r.kind]}</Badge>
                      </td>
                      <td className="max-w-md">
                        <span className="text-midnight-navy">{r.description}</span>
                        {r.reference ? <span className="mt-0.5 block text-xs text-muted">Ref: {r.reference}</span> : null}
                      </td>
                      <td className="font-medium text-slate-teal">{r.matters?.reference_number ?? '—'}</td>
                      <td>
                        <SourceTag source={r.source_type} />
                      </td>
                      <td className={cn('text-right text-base font-semibold tabular-nums', amountClass(r.kind))}>
                        {r.kind === 'disbursement' ? '−' : r.kind === 'receipt' ? '+' : ''}
                        {formatMoney(Number(r.amount), r.currency)}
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

function MetricCell({
  label,
  value,
  sub,
  highlight,
  icon: Icon,
  tone,
}: {
  label: string
  value: string
  sub?: string
  highlight?: boolean
  icon?: typeof PiggyBank
  tone?: 'in' | 'out'
}) {
  return (
    <div className={cn('metric-ribbon__cell', highlight && 'metric-ribbon__cell--highlight')}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</p>
        {Icon ? (
          <Icon
            className={cn(
              'h-4 w-4 shrink-0',
              tone === 'in' && 'text-success',
              tone === 'out' && 'text-warning',
              !tone && 'text-muted-gold',
            )}
            aria-hidden
          />
        ) : null}
      </div>
      <p
        className={cn(
          'mt-1 text-2xl font-semibold tracking-tight tabular-nums',
          highlight ? 'text-midnight-navy' : 'text-midnight-navy',
        )}
      >
        {value}
      </p>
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

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <Label className="mb-1.5 block text-xs font-medium text-midnight-navy/80">{label}</Label>
      {children}
    </div>
  )
}

function kindBadgeClass(kind: CashbookKind) {
  switch (kind) {
    case 'receipt':
      return 'border-success/40 bg-success/10 text-success'
    case 'disbursement':
      return 'border-warning/40 bg-warning/10 text-warning'
    default:
      return 'border-slate-teal/30 bg-slate-teal/10 text-slate-teal'
  }
}

function amountClass(kind: CashbookKind) {
  if (kind === 'disbursement') return 'text-warning'
  if (kind === 'receipt') return 'text-midnight-navy'
  return 'text-slate-teal'
}

function SourceTag({ source }: { source: string | null }) {
  const auto = source && source !== 'manual'
  const label = source === 'payment' ? 'Invoice payment' : source === 'expense' ? 'Expense paid' : auto ? source : 'Manual'
  return (
    <span
      className={cn(
        'inline-block rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide',
        auto ? 'bg-midnight-navy/8 text-midnight-navy' : 'bg-warm-ivory text-muted',
      )}
    >
      {label}
    </span>
  )
}