import { type ReactNode, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  FileCheck2,
  Landmark,
  Plus,
  Scale,
  Wallet,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MatterSelect } from '@/components/ui/matter-select'
import { Select } from '@/components/ui/select'
import { EmptyState } from '@/components/layout/empty-state'
import { CurrencyFilter } from '@/components/ui/currency-filter'
import { useFirm } from '@/features/firms/firm-provider'
import { normalizeCurrencyCode } from '@/lib/currencies'
import { uniqueCurrencyCodes } from '@/lib/currency-aggregate'
import { formatMoney } from '@/lib/money'
import { enrichMatterRowsWithClientCompany, fetchMatterOptions } from '@/features/matters/matter-options'
import { formatMatterBrief } from '@/lib/matter-label'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

type FundAction = 'deposit' | 'refund' | 'disbursement' | 'apply'

type AccountRow = {
  id: string
  matter_id: string
  label: string
  balance: number
  currency: string
  matters?: { reference_number: string; title: string; clientCompanyName: string } | null
}

type LedgerRow = {
  id: string
  client_fund_account_id: string
  entry_type: string
  amount: number
  entry_date: string
  description: string
  reference: string | null
}

const ACTIONS: { value: FundAction; label: string; short: string; icon: typeof Wallet }[] = [
  { value: 'deposit', label: 'Deposit', short: 'Money in', icon: ArrowDownLeft },
  { value: 'disbursement', label: 'Disburse', short: 'Pay third party', icon: ArrowUpRight },
  { value: 'refund', label: 'Refund', short: 'Return to client', icon: Wallet },
  { value: 'apply', label: 'Apply', short: 'To invoice', icon: FileCheck2 },
]

export function ClientFundsPanel({ firmId }: { firmId: string }) {
  const queryClient = useQueryClient()
  const { firm, hasPermission } = useFirm()
  const defaultCurrency = normalizeCurrencyCode(firm?.default_currency)
  const [currencyFilter, setCurrencyFilter] = useState(defaultCurrency)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [selectedAccountId, setSelectedAccountId] = useState('')
  const [action, setAction] = useState<FundAction>('deposit')
  const [openAccountMatterId, setOpenAccountMatterId] = useState('')
  const [form, setForm] = useState(() => ({
    amount: '',
    description: '',
    entry_date: new Date().toISOString().slice(0, 10),
    reference: '',
    invoice_id: '',
  }))

  const accountsQuery = useQuery({
    queryKey: ['client-fund-accounts', firmId],
    enabled: hasPermission('trust.read'),
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('client_fund_accounts')
        .select('id, matter_id, label, balance, currency')
        .eq('firm_id', firmId)
        .order('updated_at', { ascending: false })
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
      return raw.map((r) => ({ ...r, matters: map.get(r.matter_id) ?? null })) as AccountRow[]
    },
  })

  const ledgerQuery = useQuery({
    queryKey: ['fund-ledger', firmId, selectedAccountId],
    enabled: hasPermission('trust.read') && Boolean(selectedAccountId),
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('fund_ledger_entries')
        .select('id, client_fund_account_id, entry_type, amount, entry_date, description, reference')
        .eq('firm_id', firmId)
        .eq('client_fund_account_id', selectedAccountId)
        .order('entry_date', { ascending: false })
        .limit(100)
      if (qErr) throw qErr
      return (data ?? []) as LedgerRow[]
    },
  })

  const mattersQuery = useQuery({
    queryKey: ['fund-matter-options', firmId],
    enabled: hasPermission('trust.manage'),
    queryFn: () => fetchMatterOptions(firmId, 100),
  })

  const invoicesQuery = useQuery({
    queryKey: ['fund-invoices', firmId, selectedAccountId],
    enabled: action === 'apply' && Boolean(selectedAccountId),
    queryFn: async () => {
      const acct = accountsQuery.data?.find((a) => a.id === selectedAccountId)
      if (!acct) return []
      const { data } = await supabase
        .from('invoices')
        .select('id, invoice_number, total, amount_paid, status, currency')
        .eq('firm_id', firmId)
        .eq('matter_id', acct.matter_id)
        .in('status', ['issued', 'partially_paid'])
      return data ?? []
    },
  })

  const stats = useMemo(() => {
    const accounts = accountsQuery.data ?? []
    const currency = normalizeCurrencyCode(currencyFilter)
    const inCurrency = accounts.filter((a) => normalizeCurrencyCode(a.currency) === currency)
    const totalBalance = inCurrency.reduce((s, a) => s + Number(a.balance), 0)
    return {
      currency,
      totalBalance,
      count: inCurrency.length,
      currencies: uniqueCurrencyCodes(accounts, (a) => a.currency),
    }
  }, [accountsQuery.data, currencyFilter])

  const selectedAccount = useMemo(
    () => (accountsQuery.data ?? []).find((a) => a.id === selectedAccountId) ?? null,
    [accountsQuery.data, selectedAccountId],
  )

  const allowedActions = useMemo(
    () => ACTIONS.filter((a) => canAction(hasPermission, a.value)),
    [hasPermission],
  )

  const openAccount = async () => {
    if (!openAccountMatterId) {
      setError('Select a matter for the trust account.')
      return
    }
    setBusy(true)
    setError(null)
    const { data, error: cErr } = await supabase.rpc('create_client_fund_account', {
      p_firm_id: firmId,
      p_matter_id: openAccountMatterId,
    })
    setBusy(false)
    if (cErr) setError(cErr.message)
    else {
      await queryClient.invalidateQueries({ queryKey: ['client-fund-accounts', firmId] })
      if (data) setSelectedAccountId(String(data))
      setOpenAccountMatterId('')
    }
  }

  const postEntry = async () => {
    const amount = Number(form.amount)
    if (!selectedAccountId) {
      setError('Select a client fund account.')
      return
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid amount.')
      return
    }
    if (!form.description.trim() && action !== 'apply') {
      setError('Description is required.')
      return
    }
    setBusy(true)
    setError(null)
    if (action === 'apply') {
      if (!form.invoice_id) {
        setBusy(false)
        setError('Select an invoice.')
        return
      }
      const { error: aErr } = await supabase.rpc('apply_client_fund_to_invoice', {
        p_firm_id: firmId,
        p_account_id: selectedAccountId,
        p_invoice_id: form.invoice_id,
        p_amount: amount,
        p_reference: form.reference.trim() || undefined,
      })
      setBusy(false)
      if (aErr) setError(aErr.message)
      else {
        setForm((s) => ({ ...s, amount: '', description: '', reference: '', invoice_id: '' }))
        await refresh()
      }
      return
    }
    const { error: pErr } = await supabase.rpc('post_client_fund_entry', {
      p_firm_id: firmId,
      p_account_id: selectedAccountId,
      p_entry_type: action,
      p_amount: amount,
      p_description: form.description.trim(),
      p_entry_date: form.entry_date,
      p_reference: form.reference.trim() || undefined,
    })
    setBusy(false)
    if (pErr) setError(pErr.message)
    else {
      setForm((s) => ({ ...s, amount: '', description: '', reference: '' }))
      await refresh()
    }
  }

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['client-fund-accounts', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['fund-ledger', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['invoices', firmId] })
  }

  if (!hasPermission('trust.read')) {
    return <Alert variant="warning">You do not have permission to view client funds.</Alert>
  }

  const accounts = accountsQuery.data ?? []
  const canPost =
    selectedAccountId &&
    allowedActions.length > 0 &&
    (hasPermission('trust.deposit') || hasPermission('trust.disburse') || hasPermission('trust.apply_invoice'))

  return (
    <div className="workspace-full space-y-6">
      {error ? <Alert variant="error">{error}</Alert> : null}

      <CurrencyFilter
        value={currencyFilter}
        currencies={stats.currencies}
        firmDefault={defaultCurrency}
        onChange={setCurrencyFilter}
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-stretch">
        <div className="trust-hero">
          <div className="pointer-events-none absolute -right-8 -top-10 opacity-[0.12]">
            <Landmark className="h-40 w-40" strokeWidth={1} />
          </div>
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-gold/90">Client trust</p>
              <p className="mt-1 font-display text-3xl font-semibold tracking-tight tabular-nums">
                {formatMoney(stats.totalBalance, stats.currency)}
              </p>
              <p className="mt-1 text-sm text-white/70">Total balance across {stats.count} account{stats.count === 1 ? '' : 's'}</p>
            </div>
            {selectedAccount ? (
              <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm">
                <p className="text-[10px] uppercase tracking-wider text-white/60">Selected</p>
                <p className="font-medium text-[#f4f2ed]">{formatMatterBrief(selectedAccount.matters)}</p>
                <p className="text-lg font-semibold tabular-nums">{formatMoney(Number(selectedAccount.balance), selectedAccount.currency)}</p>
              </div>
            ) : null}
          </div>
        </div>
        <div className="flex flex-col justify-center gap-2 rounded-[var(--radius-panel)] border border-dashed border-border/90 bg-surface/80 px-4 py-3 text-xs text-muted lg:max-w-xs">
          <p className="flex items-start gap-2 text-sm text-midnight-navy">
            <Scale className="mt-0.5 h-4 w-4 shrink-0 text-muted-gold" aria-hidden />
            Trust is separate from operating cashbook. Invoice applications update trust and billing only.
          </p>
        </div>
      </div>

      <div className="workflow-pipeline flex flex-wrap items-center gap-2 rounded-[var(--radius-panel)] border border-border/70 bg-warm-ivory/40 px-4 py-2.5 text-xs">
        <span className="workflow-pipeline__step">Open account</span>
        <span className="text-muted-gold">→</span>
        <span className="workflow-pipeline__step">Deposit</span>
        <span className="text-muted-gold">→</span>
        <span className="workflow-pipeline__step">Apply / disburse</span>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(300px,360px)_1fr]">
        <aside className="composer-aside composer-aside--trust space-y-5 xl:sticky xl:top-4 xl:self-start">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-muted-gold/20 text-midnight-navy">
              <Building2 className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-semibold text-midnight-navy">Trust desk</h2>
              <p className="text-xs text-muted">Open accounts and post movements</p>
            </div>
          </div>

          {hasPermission('trust.manage') ? (
            <FormSection title="Open account">
              <MatterSelect
                matters={mattersQuery.data ?? []}
                value={openAccountMatterId}
                onChange={setOpenAccountMatterId}
              />
              <Button type="button" className="mt-2 w-full" loading={busy} onClick={() => void openAccount()}>
                <Plus className="h-4 w-4" /> Open trust account
              </Button>
            </FormSection>
          ) : null}

          {canPost ? (
            <FormSection title="Transaction type" className={hasPermission('trust.manage') ? 'border-t border-border/50 pt-4' : ''}>
              <div className="grid grid-cols-2 gap-1.5">
                {allowedActions.map((opt) => {
                  const Icon = opt.icon
                  const active = action === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className={cn(
                        'flex flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition-all',
                        active
                          ? 'border-midnight-navy/30 bg-midnight-navy text-[#f4f2ed] shadow-sm'
                          : 'border-border/80 bg-surface hover:border-muted-gold/40',
                      )}
                      onClick={() => setAction(opt.value)}
                    >
                      <Icon className={cn('h-4 w-4', active ? 'text-muted-gold' : 'text-slate-teal')} />
                      <span className="text-xs font-semibold">{opt.label}</span>
                      <span className={cn('text-[10px]', active ? 'text-white/70' : 'text-muted')}>{opt.short}</span>
                    </button>
                  )
                })}
              </div>
            </FormSection>
          ) : null}

          {canPost && selectedAccountId ? (
            <FormSection title="Details">
              {action === 'apply' ? (
                <Field label="Invoice">
                  <Select value={form.invoice_id} onChange={(e) => setForm((s) => ({ ...s, invoice_id: e.target.value }))}>
                    <option value="">Issued invoice…</option>
                    {(invoicesQuery.data ?? []).map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoice_number} — due{' '}
                        {formatMoney(Number(inv.total) - Number(inv.amount_paid), inv.currency ?? selectedAccount?.currency ?? 'PHP')}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : (
                <Field label="Description">
                  <Input
                    placeholder="Narrative for the ledger"
                    value={form.description}
                    onChange={(e) => setForm((s) => ({ ...s, description: e.target.value }))}
                  />
                </Field>
              )}
              <div className="grid grid-cols-2 gap-2">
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
              <Field label="Reference (optional)">
                <Input value={form.reference} onChange={(e) => setForm((s) => ({ ...s, reference: e.target.value }))} />
              </Field>
              <Button type="button" className="w-full" loading={busy} onClick={() => void postEntry()}>
                Post {action === 'apply' ? 'application' : action}
              </Button>
            </FormSection>
          ) : (
            <p className="rounded-lg border border-dashed border-border/80 bg-surface/60 px-3 py-4 text-center text-xs text-muted">
              {accounts.length ? 'Select an account to post deposits, refunds, or applications.' : 'Open a trust account on a matter to get started.'}
            </p>
          )}
        </aside>

        <section className="ledger-frame flex min-h-[360px] flex-col">
          <div className="ledger-frame__bar">
            <span className="font-display text-base font-semibold">Trust accounts</span>
            <Badge className="border-white/20 bg-white/10 font-normal text-[#f4f2ed]">{accounts.length} matters</Badge>
          </div>

          {accountsQuery.isLoading ? (
            <p className="p-8 text-sm text-muted">Loading accounts…</p>
          ) : !accounts.length ? (
            <div className="flex flex-1 flex-col items-center justify-center border-t border-dashed border-border/60 bg-warm-ivory/25 p-8">
              <EmptyState
                icon={Landmark}
                title="No trust accounts yet"
                description="Link client funds to a matter. Deposits and invoice applications stay in this ledger—not operating cash."
              />
              {hasPermission('trust.manage') ? (
                <div className="mt-6 flex w-full max-w-md flex-col gap-2 sm:flex-row">
                  <MatterSelect
                    matters={mattersQuery.data ?? []}
                    value={openAccountMatterId}
                    onChange={setOpenAccountMatterId}
                    showSearch={false}
                  />
                  <Button type="button" loading={busy} onClick={() => void openAccount()}>
                    Open account
                  </Button>
                </div>
              ) : null}
            </div>
          ) : (
            <>
              <div className="grid gap-3 border-b border-border/60 p-4 sm:grid-cols-2 lg:grid-cols-3">
                {accounts.map((a) => {
                  const active = selectedAccountId === a.id
                  return (
                    <button
                      key={a.id}
                      type="button"
                      className={cn('trust-account-card', active && 'trust-account-card--active')}
                      onClick={() => setSelectedAccountId(a.id)}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 text-left">
                          <p className="truncate text-sm font-semibold text-slate-teal">{formatMatterBrief(a.matters)}</p>
                          {a.label?.trim() ? <p className="truncate text-xs text-muted">{a.label}</p> : null}
                        </div>
                        {active ? (
                          <Badge className="shrink-0 border-muted-gold/40 bg-muted-gold/15 text-midnight-navy">Active</Badge>
                        ) : null}
                      </div>
                      <p className="text-2xl font-semibold tracking-tight text-midnight-navy tabular-nums">
                        {formatMoney(Number(a.balance), a.currency)}
                      </p>
                      <p className="text-[10px] uppercase tracking-wide text-muted">{a.label}</p>
                    </button>
                  )
                })}
              </div>

              {selectedAccountId ? (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="ledger-toolbar">
                    <span className="text-sm font-medium text-midnight-navy">Account ledger</span>
                    <span className="text-xs text-muted">{(ledgerQuery.data ?? []).length} movements</span>
                  </div>
                  {ledgerQuery.isLoading ? (
                    <p className="p-6 text-sm text-muted">Loading ledger…</p>
                  ) : !(ledgerQuery.data ?? []).length ? (
                    <p className="flex flex-1 items-center justify-center p-8 text-sm text-muted">No trust movements yet — post a deposit.</p>
                  ) : (
                    <div className="min-h-0 flex-1 overflow-x-auto">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Type</th>
                            <th>Description</th>
                            <th className="text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(ledgerQuery.data ?? []).map((r) => (
                            <tr key={r.id}>
                              <td className="whitespace-nowrap tabular-nums">{r.entry_date}</td>
                              <td>
                                <Badge className={ledgerBadgeClass(r.entry_type)}>{r.entry_type.replaceAll('_', ' ')}</Badge>
                              </td>
                              <td className="max-w-sm">
                                {r.description}
                                {r.reference ? <span className="mt-0.5 block text-xs text-muted">Ref: {r.reference}</span> : null}
                              </td>
                              <td className="text-right font-semibold tabular-nums">
                                {formatMoney(Number(r.amount), selectedAccount?.currency ?? 'PHP')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : (
                <p className="p-8 text-center text-sm text-muted">Select an account card to view its ledger and post transactions.</p>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  )
}

function ledgerBadgeClass(type: string) {
  if (type === 'deposit') return 'border-success/40 bg-success/10 text-success'
  if (type === 'invoice_application') return 'border-slate-teal/30 bg-slate-teal/10 text-slate-teal'
  return 'border-warning/40 bg-warning/10 text-warning'
}

function canAction(hasPermission: (p: string) => boolean, action: FundAction) {
  if (action === 'deposit') return hasPermission('trust.deposit')
  if (action === 'apply') return hasPermission('trust.apply_invoice')
  return hasPermission('trust.disburse')
}

function FormSection({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-2', className)}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-teal">{title}</p>
      {children}
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <Label className="mb-1 block text-xs font-medium text-midnight-navy/80">{label}</Label>
      {children}
    </div>
  )
}