import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BadgeDollarSign, FileText, Mail, Plus, Trash2, Wallet } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MatterSelect } from '@/components/ui/matter-select'
import { Select } from '@/components/ui/select'
import { EmptyState } from '@/components/layout/empty-state'
import { useFirm } from '@/features/firms/firm-provider'
import { CurrencyFilter } from '@/components/ui/currency-filter'
import { normalizeCurrencyCode } from '@/lib/currencies'
import { sumInCurrency, uniqueCurrencyCodes } from '@/lib/currency-aggregate'
import { BillingAmountDual, billingFxLockFromInvoice } from '@/lib/billing-currency-display'
import { formatMoney } from '@/lib/money'
import { resendClientInvoiceNotification } from '@/features/finance/billing-notifications-api'
import {
  sendBillingStatementEmailWithPdf,
  sendClientInvoiceEmailWithPdf,
  type BillingComposeEmailKind,
} from '@/features/billing/billing-email-api'
import { BillingEmailComposeDialog } from '@/features/billing/billing-email-compose-dialog'
import {
  DraftBillingCreatedModal,
  type DraftBillingCreatedSummary,
} from '@/features/billing/draft-billing-created-modal'
import { flushFirmPendingEmails } from '@/lib/flush-firm-emails'
import {
  downloadBillingStatementPdf,
  downloadInvoicePdf,
  fetchFirmInvoiceDocument,
} from '@/features/finance/invoice-document'
import {
  issueBillingStatement,
  markBillingStatementPaid,
  ensureBillingStatementNumber,
  retrofitLegacyBillingStatement,
} from '@/features/billing/billing-transaction-api'
import { InvoiceRecipientDialog, type InvoiceRecipient } from '@/features/billing/invoice-recipient-dialog'
import { createBillingStatementPdfAttachment, createInvoicePdfAttachment } from '@/lib/client-document-pdf'
import { CurrencySelect } from '@/components/ui/currency-select'
import { ManualBillingForm } from '@/features/billing/manual-billing-form'
import { fetchFirmBillingExposure } from '@/lib/firm-billing-exposure'
import { formatUserError } from '@/lib/user-messages'
import { expenseBillingStatusLabel } from '@/features/expenses/expense-billing-status'
import { timeBillingStatusLabel } from '@/features/billing/time-billing-status'
import { fetchBillingClientOptions } from '@/features/billing/billing-client-options'
import {
  enrichMatterRowsWithClientCompany,
  fetchMatterClientBillingDefaults,
  fetchMatterOptions,
  matterMatchesClientContact,
} from '@/features/matters/matter-options'
import { formatMatterBrief, type MatterOption } from '@/lib/matter-label'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import {
  isFormalInvoiceIssued,
  isPendingPaymentStatus,
  isStatementPaidReadyForInvoice,
  billingReferenceDisplay,
  isLegacyUnpaidDirectInvoice,
  statusDisplayLabel,
} from '@/lib/invoice-workflow'

type InvoiceRow = {
  id: string
  matter_id: string
  status: string
  invoice_number: string | null
  billing_statement_number: string | null
  currency: string
  tax_amount: number
  total: number
  amount_paid: number
  billing_fx_quote_currency?: string | null
  billing_fx_rate?: number | null
  billing_fx_locked_on?: string | null
  due_date?: string | null
  matters?: { reference_number: string; title: string; clientCompanyName?: string } | null
}

export function BillingPanel({
  firmId,
  view = 'create',
  onSwitchView,
}: {
  firmId: string
  view?: 'create' | 'manual'
  onSwitchView?: (view: 'create' | 'manual') => void
}) {
  const queryClient = useQueryClient()
  const { firm, hasPermission } = useFirm()
  const [error, setError] = useState<string | null>(null)
  const [emailNotice, setEmailNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const defaultCurrency = normalizeCurrencyCode(firm?.default_currency)
  const [currencyFilter, setCurrencyFilter] = useState(defaultCurrency)
  const [draftClientContactId, setDraftClientContactId] = useState('')
  const [draftMatterId, setDraftMatterId] = useState('')
  const [draftRate, setDraftRate] = useState('')
  const [draftCurrency, setDraftCurrency] = useState(defaultCurrency)
  const [draftVat, setDraftVat] = useState(false)
  const [unbilledDateFrom, setUnbilledDateFrom] = useState('')
  const [unbilledDateTo, setUnbilledDateTo] = useState('')
  const [unbilledMatterFilter, setUnbilledMatterFilter] = useState('')
  const [selectedDraftTimeEntryIds, setSelectedDraftTimeEntryIds] = useState<string[]>([])
  const [selectedDraftExpenseIds, setSelectedDraftExpenseIds] = useState<string[]>([])
  const [paymentInvoiceId, setPaymentInvoiceId] = useState('')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [recipientInvoiceId, setRecipientInvoiceId] = useState<string | null>(null)
  const [recipientMode, setRecipientMode] = useState<'issue' | 'resend' | 'confirm_paid'>('issue')
  const [composeInvoiceId, setComposeInvoiceId] = useState<string | null>(null)
  const [composeBillingRef, setComposeBillingRef] = useState<string | null>(null)
  const [composeEmailKind, setComposeEmailKind] = useState<BillingComposeEmailKind>('billing_statement')
  const rateOverrideMatterIdRef = useRef<string | null>(null)
  const [draftRateOverride, setDraftRateOverride] = useState(false)
  const clientFilterManualRef = useRef(false)
  const [draftCreatedSummary, setDraftCreatedSummary] = useState<DraftBillingCreatedSummary | null>(null)

  const mattersQuery = useQuery({
    queryKey: ['billing-matter-options', firmId],
    enabled: hasPermission('billing.create'),
    queryFn: () => fetchMatterOptions(firmId, 300),
  })

  const billingClientsQuery = useQuery({
    queryKey: ['billing-client-options', firmId],
    enabled: hasPermission('billing.create'),
    queryFn: () => fetchBillingClientOptions(firmId),
  })

  const clientOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const c of billingClientsQuery.data ?? []) map.set(c.id, c.name)
    for (const m of mattersQuery.data ?? []) {
      if (!m.client_contact_id) continue
      const name =
        m.clientCompanyName?.trim() ||
        m.client_name?.trim() ||
        map.get(m.client_contact_id) ||
        'Client'
      map.set(m.client_contact_id, name)
    }
    if (draftClientContactId && !map.has(draftClientContactId)) {
      const fromMatter = (mattersQuery.data ?? []).find((m) => m.client_contact_id === draftClientContactId)
      map.set(
        draftClientContactId,
        fromMatter?.clientCompanyName?.trim() || fromMatter?.client_name?.trim() || 'Selected client',
      )
    }
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [billingClientsQuery.data, mattersQuery.data, draftClientContactId])

  const mattersForSelect = useMemo(() => {
    const all = mattersQuery.data ?? []
    if (!draftClientContactId || !clientFilterManualRef.current) return all
    const matched = all.filter((m) => matterMatchesClientContact(m, draftClientContactId))
    if (matched.length > 0) return matched
    return all
  }, [mattersQuery.data, draftClientContactId])

  const clientFilterShowsFallback = useMemo(() => {
    if (!draftClientContactId || !clientFilterManualRef.current) return false
    const all = mattersQuery.data ?? []
    const matched = all.filter((m) => matterMatchesClientContact(m, draftClientContactId))
    return matched.length === 0 && all.length > 0
  }, [mattersQuery.data, draftClientContactId])

  const clientBillingQuery = useQuery({
    queryKey: ['matter-client-billing', firmId, draftMatterId],
    enabled: Boolean(draftMatterId) && hasPermission('billing.create'),
    staleTime: 0,
    refetchOnMount: 'always',
    queryFn: () => fetchMatterClientBillingDefaults(firmId, draftMatterId),
  })

  useEffect(() => {
    if (!firmId || !draftMatterId || !hasPermission('billing.create')) return
    void queryClient.refetchQueries({ queryKey: ['matter-client-billing', firmId, draftMatterId] })
  }, [draftMatterId, firmId, hasPermission, queryClient])

  const unbilledQuery = useQuery({
    queryKey: ['unbilled-time', firmId, draftMatterId, unbilledDateFrom, unbilledDateTo],
    enabled: Boolean(draftMatterId) && hasPermission('billing.create'),
    queryFn: async () => {
      let q = supabase
        .from('time_entries')
        .select('id, amount, duration_minutes, description, currency, entry_date, matter_id, user_id')
        .eq('firm_id', firmId)
        .eq('matter_id', draftMatterId)
        .eq('billable', true)
        .is('invoice_line_id', null)
        .order('entry_date', { ascending: true })
      if (unbilledDateFrom) q = q.gte('entry_date', unbilledDateFrom)
      if (unbilledDateTo) q = q.lte('entry_date', unbilledDateTo)
      const { data, error: qErr } = await q
      if (qErr) throw qErr
      const rows = data ?? []
      const userIds = [...new Set(rows.map((r) => r.user_id))]
      const nameMap = new Map<string, string>()
      if (userIds.length) {
        const { data: profiles } = await supabase.from('profiles').select('id, full_name').in('id', userIds)
        for (const p of profiles ?? []) nameMap.set(p.id, p.full_name?.trim() || 'Staff')
      }
      const matter = (mattersQuery.data ?? []).find((m) => m.id === draftMatterId)
      const matterLabel = formatMatterBrief(matter)
      return rows.map((r) => ({
        ...r,
        recorderName: nameMap.get(r.user_id) ?? 'Staff',
        matterLabel,
      }))
    },
  })

  useEffect(() => {
    if (!draftMatterId) {
      rateOverrideMatterIdRef.current = null
      setDraftClientContactId('')
      setDraftRate('')
      return
    }
    if (rateOverrideMatterIdRef.current !== draftMatterId) {
      rateOverrideMatterIdRef.current = null
      setDraftRateOverride(false)
    }
  }, [draftMatterId])

  useEffect(() => {
    if (!draftMatterId) return
    if (!clientBillingQuery.isFetched) return
    if (clientBillingQuery.isFetching) return

    const d = clientBillingQuery.data
    if (d?.clientContactId && !clientFilterManualRef.current) setDraftClientContactId(d.clientContactId)

    if (clientBillingQuery.isError) return

    if (!d) return

    const cur = d.billingCurrency ?? d.matterBillingCurrency
    if (cur) setDraftCurrency(normalizeCurrencyCode(cur))

    if (rateOverrideMatterIdRef.current === draftMatterId) return

    if (d.defaultHourlyRate != null && d.defaultHourlyRate > 0) {
      setDraftRate(String(d.defaultHourlyRate))
    } else {
      setDraftRate('')
    }
  }, [
    draftMatterId,
    clientBillingQuery.isFetched,
    clientBillingQuery.isFetching,
    clientBillingQuery.isError,
    clientBillingQuery.data,
    clientBillingQuery.dataUpdatedAt,
  ])

  const resolvedClientContactId =
    draftClientContactId || clientBillingQuery.data?.clientContactId || ''

  const serverStandardRate = useMemo(() => {
    const fromQuery = clientBillingQuery.data?.defaultHourlyRate
    if (fromQuery != null && fromQuery > 0) return fromQuery
    const matter = (mattersQuery.data ?? []).find((m) => m.id === draftMatterId)
    const fromMatter = matter?.client_default_hourly_rate
    if (fromMatter != null && fromMatter > 0) return fromMatter
    return null
  }, [clientBillingQuery.data?.defaultHourlyRate, mattersQuery.data, draftMatterId])

  const draftBillingRateStatus = useMemo(() => {
    if (!draftMatterId) return { kind: 'idle' as const }
    if (clientBillingQuery.isLoading || (clientBillingQuery.isFetching && !clientBillingQuery.isFetched)) {
      return { kind: 'loading' as const }
    }
    if (clientBillingQuery.isError) {
      return { kind: 'error' as const, message: (clientBillingQuery.error as Error).message }
    }
    if (!clientBillingQuery.isSuccess) return { kind: 'loading' as const }
    const d = clientBillingQuery.data
    if (!d?.clientContactId) return { kind: 'no_client' as const }
    const manual = draftRateOverride ? Number(draftRate) : 0
    const stored = serverStandardRate ?? d.defaultHourlyRate ?? 0
    const effective = manual > 0 ? manual : stored
    if (effective <= 0) return { kind: 'no_rate' as const }
    return { kind: 'ready' as const, rate: effective }
  }, [
    draftMatterId,
    draftRate,
    clientBillingQuery.isLoading,
    clientBillingQuery.isFetching,
    clientBillingQuery.isFetched,
    clientBillingQuery.isError,
    clientBillingQuery.isSuccess,
    clientBillingQuery.error,
    clientBillingQuery.data,
    draftRateOverride,
    serverStandardRate,
  ])

  const rateInputValue = useMemo(() => {
    if (draftRateOverride && draftRate.trim()) return draftRate
    if (draftRate.trim()) return draftRate
    if (serverStandardRate != null) return String(serverStandardRate)
    return ''
  }, [draftRateOverride, draftRate, serverStandardRate])

  const effectiveDraftRate = useMemo(() => {
    const fromInput = Number(rateInputValue)
    if (Number.isFinite(fromInput) && fromInput > 0) return fromInput
    if (serverStandardRate != null && serverStandardRate > 0) return serverStandardRate
    return 0
  }, [rateInputValue, serverStandardRate])

  useEffect(() => {
    setUnbilledMatterFilter(draftMatterId)
  }, [draftMatterId])

  useEffect(() => {
    if (!draftMatterId) {
      setSelectedDraftTimeEntryIds([])
      return
    }
    setSelectedDraftTimeEntryIds((unbilledQuery.data ?? []).map((t) => t.id))
  }, [draftMatterId, unbilledDateFrom, unbilledDateTo, unbilledQuery.dataUpdatedAt])

  const unbilledExpensesQuery = useQuery({
    queryKey: ['unbilled-expenses', firmId, draftMatterId],
    enabled: Boolean(draftMatterId) && hasPermission('billing.create'),
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('expenses')
        .select('id, amount, description, currency, expense_date, vendor, category_id')
        .eq('firm_id', firmId)
        .eq('matter_id', draftMatterId)
        .eq('billable', true)
        .eq('status', 'approved')
        .is('invoice_line_id', null)
        .order('expense_date', { ascending: true })
      if (qErr) throw qErr
      const rows = data ?? []
      const catIds = [...new Set(rows.map((r) => r.category_id).filter(Boolean))] as string[]
      const catMap = new Map<string, string>()
      if (catIds.length) {
        const { data: cats } = await supabase.from('expense_categories').select('id, name').in('id', catIds)
        for (const c of cats ?? []) catMap.set(c.id, c.name)
      }
      return rows.map((r) => ({
        ...r,
        categoryName: r.category_id ? (catMap.get(r.category_id) ?? null) : null,
      }))
    },
  })

  useEffect(() => {
    const cur = normalizeCurrencyCode(draftCurrency)
    const rows = unbilledExpensesQuery.data ?? []
    setSelectedDraftExpenseIds(
      rows.filter((e) => normalizeCurrencyCode(e.currency) === cur).map((e) => e.id),
    )
  }, [draftMatterId, draftCurrency, unbilledExpensesQuery.data])

  const draftPreview = useMemo(() => {
    const cur = normalizeCurrencyCode(draftCurrency)
    const rate = effectiveDraftRate
    const selectedTime = new Set(selectedDraftTimeEntryIds)
    const hours =
      (unbilledQuery.data ?? []).filter((t) => selectedTime.has(t.id)).reduce((s, t) => s + Number(t.duration_minutes), 0) /
      60
    const timeAmount = Number.isFinite(rate) && rate > 0 ? Math.round(hours * rate * 100) / 100 : 0
    const selected = new Set(selectedDraftExpenseIds)
    const expenseAmount = sumInCurrency(
      (unbilledExpensesQuery.data ?? []).filter((e) => selected.has(e.id)),
      cur,
      (e) => Number(e.amount),
      (e) => e.currency,
    )
    const subtotal = timeAmount + expenseAmount
    const vat = draftVat ? Math.round(subtotal * 0.12 * 100) / 100 : 0
    return { cur, hours, timeAmount, expenseAmount, subtotal, vat, total: subtotal + vat }
  }, [
    unbilledQuery.data,
    unbilledExpensesQuery.data,
    selectedDraftTimeEntryIds,
    selectedDraftExpenseIds,
    draftCurrency,
    effectiveDraftRate,
    draftVat,
  ])

  const exposureQuery = useQuery({
    queryKey: ['firm-billing-exposure', firmId, currencyFilter],
    enabled: hasPermission('billing.read'),
    queryFn: () => fetchFirmBillingExposure(firmId, normalizeCurrencyCode(currencyFilter)),
  })

  const invoicesQuery = useQuery({
    queryKey: ['invoices', firmId],
    enabled: hasPermission('billing.read'),
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('invoices')
        .select(
          'id, matter_id, status, invoice_number, billing_statement_number, currency, tax_amount, total, amount_paid, due_date, billing_fx_quote_currency, billing_fx_rate, billing_fx_locked_on, billing_statement_issued_at',
        )
        .eq('firm_id', firmId)
        .order('created_at', { ascending: false })
      if (qErr) throw qErr
      const raw = data ?? []
      const ids = [...new Set(raw.map((i) => i.matter_id))]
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
      return raw.map((i) => ({ ...i, matters: map.get(i.matter_id) ?? null })) as InvoiceRow[]
    },
  })

  const createDraft = async () => {
    if (!draftMatterId) {
      setError('Select a matter for the draft billing.')
      return
    }
    const hasTime = selectedDraftTimeEntryIds.length > 0
    const hasExpenses = selectedDraftExpenseIds.length > 0
    if (!hasTime && !hasExpenses) {
      setError('Select at least one unbilled time entry or approved expense for this matter.')
      return
    }
    const rate = effectiveDraftRate
    if (hasTime && rate <= 0) {
      if (draftBillingRateStatus.kind === 'no_client') {
        setError('This matter has no client linked. Set a client on the matter, then try again.')
      } else if (draftBillingRateStatus.kind === 'error') {
        setError(draftBillingRateStatus.message)
      } else {
        setError('No standard hourly rate is saved for this client. Enter a rate below or save one under Contacts → Billing settings.')
      }
      return
    }
    const matter = (mattersQuery.data ?? []).find((m) => m.id === draftMatterId)
    const matterLabel = formatMatterBrief(matter)
    const clientName =
      clientOptions.find((c) => c.id === resolvedClientContactId)?.name ??
      matter?.clientCompanyName?.trim() ??
      matter?.client_name?.trim() ??
      null
    const successSummary: DraftBillingCreatedSummary = {
      matterLabel,
      clientName,
      timeEntryCount: hasTime ? selectedDraftTimeEntryIds.length : 0,
      timeMinutes: Math.round(draftPreview.hours * 60),
      expenseCount: hasExpenses ? selectedDraftExpenseIds.length : 0,
      currency: draftPreview.cur,
      subtotal: draftPreview.subtotal,
      vat: draftPreview.vat,
      total: draftPreview.total,
    }

    setBusy(true)
    setError(null)
    const { error: cErr } = await supabase.rpc('create_draft_invoice_priced_time', {
      p_firm_id: firmId,
      p_matter_id: draftMatterId,
      p_currency: normalizeCurrencyCode(draftCurrency),
      p_rate_per_hour: rate > 0 ? rate : 1,
      p_vat_included: draftVat,
      p_expense_ids: hasExpenses ? selectedDraftExpenseIds : [],
      p_time_entry_ids: hasTime ? selectedDraftTimeEntryIds : [],
    })
    setBusy(false)
    if (cErr) setError(formatUserError(cErr, 'Could not create the draft billing.'))
    else {
      setDraftRate('')
      setDraftCreatedSummary(successSummary)
      await queryClient.invalidateQueries({ queryKey: ['invoices', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['firm-billing-exposure', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['time-entries', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['expenses', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['unbilled-time', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['unbilled-expenses', firmId] })
      setSelectedDraftExpenseIds([])
      setSelectedDraftTimeEntryIds([])
    }
  }

  const discardDraft = async (invoiceId: string) => {
    if (!window.confirm('Delete this draft billing statement? Linked time and expenses will be unbilled again.')) return
    setBusy(true)
    setError(null)
    const { error: dErr } = await supabase.rpc('delete_draft_billing_statement', {
      p_firm_id: firmId,
      p_invoice_id: invoiceId,
    })
    setBusy(false)
    if (dErr) setError(formatUserError(dErr, 'Could not delete this draft.'))
    else {
      await queryClient.invalidateQueries({ queryKey: ['invoices', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['firm-billing-exposure', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['time-entries', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['expenses', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['unbilled-time', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['unbilled-expenses', firmId] })
    }
  }

  const toggleDraftVat = async (invoiceId: string, vatIncluded: boolean) => {
    setError(null)
    const { error: vErr } = await supabase.rpc('update_draft_invoice_vat', {
      p_firm_id: firmId,
      p_invoice_id: invoiceId,
      p_vat_included: vatIncluded,
    })
    if (vErr) setError(formatUserError(vErr, 'Could not update VAT on this draft.'))
    await queryClient.invalidateQueries({ queryKey: ['invoices', firmId] })
  }

  const issueWithRecipients = async (invoiceId: string, contactIds: string[]) => {
    setError(null)
    const { data, error: iErr } = await supabase.rpc('issue_invoice', {
      p_firm_id: firmId,
      p_invoice_id: invoiceId,
      p_notify_client: true,
      p_recipient_contact_ids: contactIds,
    })
    if (iErr) setError(formatUserError(iErr, 'Could not issue invoice.'))
    else {
      const notify = data as { notification?: { skipped_email?: boolean; queued_email_count?: number } } | null
      if (notify?.notification?.skipped_email) {
        setError('Invoice issued. No recipients selected or no email on file.')
      } else {
        try {
          await flushFirmPendingEmails(firmId)
        } catch {
          /* queued — cron or manual flush will deliver */
        }
      }
      await queryClient.invalidateQueries({ queryKey: ['invoices', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['firm-billing-exposure', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['firm-finance-invoices', firmId] })
    }
  }

  const openIssueRecipients = (invoiceId: string) => {
    void runBillingEmailAction(invoiceId, 'issue', issueWithRecipients)
  }

  const resendWithRecipients = async (invoiceId: string, contactIds: string[]) => {
    setError(null)
    try {
      await resendClientInvoiceNotification(firmId, invoiceId, contactIds)
      try {
        await flushFirmPendingEmails(firmId)
      } catch {
        /* delivery worker or cron */
      }
    } catch (e) {
      setError(formatUserError(e, 'Could not queue invoice email.'))
    }
  }

  const ensureBillingRefForDocument = async (invoiceId: string) => {
    const row = (invoicesQuery.data ?? []).find((i) => i.id === invoiceId)
    if (row?.billing_statement_number?.trim()) return row.billing_statement_number.trim()
    if (row?.status === 'draft') throw new Error('billing_statement_not_issued')
    if (!hasPermission('billing.issue')) throw new Error('missing_permission')
    const result = await ensureBillingStatementNumber(firmId, invoiceId)
    await queryClient.invalidateQueries({ queryKey: ['invoices', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['firm-finance-invoices', firmId] })
    return result.billing_statement_number?.trim() ?? null
  }

  const downloadStatementPdf = async (invoiceId: string) => {
    setError(null)
    setBusy(true)
    try {
      await ensureBillingRefForDocument(invoiceId)
      const doc = await fetchFirmInvoiceDocument(firmId, invoiceId)
      await downloadBillingStatementPdf(doc)
    } catch (e) {
      setError(formatUserError(e, 'Could not generate billing PDF.'))
    } finally {
      setBusy(false)
    }
  }

  const downloadPdf = async (invoiceId: string) => {
    setError(null)
    setBusy(true)
    try {
      const doc = await fetchFirmInvoiceDocument(firmId, invoiceId)
      await downloadInvoicePdf(doc)
    } catch (e) {
      setError(formatUserError(e, 'Could not generate invoice PDF.'))
    } finally {
      setBusy(false)
    }
  }

  const openBillingCompose = async (
    invoiceId: string,
    kind: BillingComposeEmailKind = 'billing_statement',
  ) => {
    setError(null)
    setBusy(true)
    try {
      const ref = await ensureBillingRefForDocument(invoiceId)
      setComposeBillingRef(ref)
      setComposeEmailKind(kind)
      setComposeInvoiceId(invoiceId)
    } catch (e) {
      setError(formatUserError(e, 'Could not open billing email. Assign or issue billing first.'))
    } finally {
      setBusy(false)
    }
  }

  const issueBillingThenCompose = async (invoiceId: string) => {
    setBusy(true)
    setError(null)
    try {
      await issueBillingStatement(firmId, invoiceId, null, { notifyClient: false })
      await queryClient.invalidateQueries({ queryKey: ['invoices', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['firm-billing-exposure', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['firm-finance-invoices', firmId] })
      await openBillingCompose(invoiceId)
    } catch (e) {
      setError(formatUserError(e, 'Could not issue billing statement.'))
    } finally {
      setBusy(false)
    }
  }

  const submitBillingComposeEmail = async (
    invoiceId: string,
    payload: {
      kind: BillingComposeEmailKind
      recipientIds: string[]
      subject: string
      bodyText: string
    },
  ) => {
    setError(null)
    setEmailNotice(null)
    try {
      await ensureBillingRefForDocument(invoiceId)
      if (payload.kind === 'client_paid') {
        let doc = await fetchFirmInvoiceDocument(firmId, invoiceId)
        if (!doc.invoice.invoice_number?.trim()) {
          await markBillingStatementPaid(firmId, invoiceId, {
            autoIssueInvoice: true,
            notifyClient: false,
            recipientContactIds: payload.recipientIds,
          })
          await queryClient.invalidateQueries({ queryKey: ['invoices', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['firm-billing-exposure', firmId] })
          await queryClient.invalidateQueries({ queryKey: ['firm-finance-invoices', firmId] })
          doc = await fetchFirmInvoiceDocument(firmId, invoiceId)
        }
        const pdf = await createInvoicePdfAttachment(doc)
        const result = await sendClientInvoiceEmailWithPdf(firmId, invoiceId, {
          recipientContactIds: payload.recipientIds,
          subject: payload.subject,
          bodyText: payload.bodyText,
          pdfFilename: pdf.filename,
          pdfBase64: pdf.content,
        })
        const n = result.queued_email_count ?? payload.recipientIds.length
        setEmailNotice(
          n === 1
            ? 'Client paid email with invoice PDF sent to 1 recipient.'
            : `Client paid email with invoice PDF sent to ${n} recipients.`,
        )
      } else {
        const doc = await fetchFirmInvoiceDocument(firmId, invoiceId)
        const pdf = await createBillingStatementPdfAttachment(doc)
        const result = await sendBillingStatementEmailWithPdf(firmId, invoiceId, {
          recipientContactIds: payload.recipientIds,
          subject: payload.subject,
          bodyText: payload.bodyText,
          pdfFilename: pdf.filename,
          pdfBase64: pdf.content,
        })
        if (result.skipped_email) {
          setError('No recipients selected or no email on file.')
          return
        }
        const n = result.queued_email_count ?? payload.recipientIds.length
        setEmailNotice(
          n === 1
            ? 'Billing email with PDF attached sent to 1 recipient.'
            : `Billing email with PDF attached sent to ${n} recipients.`,
        )
      }
      setComposeInvoiceId(null)
    } catch (e) {
      setError(formatUserError(e, 'Could not send email.'))
    }
  }

  const fetchInvoiceEmailRecipients = async (invoiceId: string) => {
    const { data, error } = await supabase.rpc('list_invoice_email_recipients', {
      p_firm_id: firmId,
      p_invoice_id: invoiceId,
    })
    if (error) throw error
    return (data ?? []) as InvoiceRecipient[]
  }

  /** Send to primary client automatically; show picker only when multiple optional recipients exist. */
  const runBillingEmailAction = async (
    invoiceId: string,
    mode: typeof recipientMode,
    run: (invoiceId: string, contactIds: string[]) => Promise<void>,
  ) => {
    setError(null)
    try {
      const list = await fetchInvoiceEmailRecipients(invoiceId)
      const optionalExtra = list.some((r) => !r.default_selected)
      if (list.length === 0 || (list.length > 1 && optionalExtra)) {
        setRecipientMode(mode)
        setRecipientInvoiceId(invoiceId)
        return
      }
      await run(invoiceId, [])
    } catch (e) {
      setError(formatUserError(e, 'Could not load client email recipients.'))
    }
  }

  const markPaidWithRecipients = async (invoiceId: string, contactIds: string[]) => {
    setError(null)
    try {
      const result = await markBillingStatementPaid(firmId, invoiceId, { recipientContactIds: contactIds })
      const invNotify = result.invoice?.notification
      if (invNotify?.skipped_email) {
        setError('Payment recorded and invoice issued. No recipients selected or no email on file for the client.')
      } else {
        try {
          await flushFirmPendingEmails(firmId)
        } catch {
          /* cron worker */
        }
      }
      await queryClient.invalidateQueries({ queryKey: ['invoices', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['firm-billing-exposure', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['firm-finance-invoices', firmId] })
    } catch (e) {
      setError(formatUserError(e, 'Could not confirm payment or issue the invoice.'))
    }
  }

  const assignLegacyBsNumber = async (invoiceId: string) => {
    setBusy(true)
    setError(null)
    try {
      const result = await retrofitLegacyBillingStatement(firmId, invoiceId)
      await queryClient.invalidateQueries({ queryKey: ['invoices', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['firm-billing-exposure', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['firm-finance-invoices', firmId] })
      if (result.billing_statement_number) {
        setError(null)
      }
    } catch (e) {
      setError(formatUserError(e, 'Could not assign a billing statement (BS) number.'))
    } finally {
      setBusy(false)
    }
  }

  const openClientPaidCompose = (invoiceId: string) => {
    void openBillingCompose(invoiceId, 'client_paid')
  }

  const recordPayment = async () => {
    const amount = Number(paymentAmount)
    if (!paymentInvoiceId || !Number.isFinite(amount) || amount <= 0) {
      setError('Select an invoice and enter a valid payment amount.')
      return
    }
    setBusy(true)
    setError(null)
    const { error: pErr } = await supabase.rpc('record_invoice_payment', {
      p_firm_id: firmId,
      p_invoice_id: paymentInvoiceId,
      p_amount: amount,
    })
    setBusy(false)
    if (pErr) setError(pErr.message)
    else {
      setPaymentAmount('')
      await queryClient.invalidateQueries({ queryKey: ['invoices', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['firm-billing-exposure', firmId] })
    }
  }

  const stats = useMemo(() => {
    const invoices = invoicesQuery.data ?? []
    const currency = normalizeCurrencyCode(currencyFilter)
    const inCurrency = invoices.filter((i) => normalizeCurrencyCode(i.currency) === currency)
    const outstanding =
      exposureQuery.data?.currency === currency
        ? exposureQuery.data.totalOutstanding
        : sumInCurrency(
            inCurrency.filter((i) => i.status === 'issued' || i.status === 'partially_paid'),
            currency,
            (i) => Number(i.total) - Number(i.amount_paid),
            (i) => i.currency,
          )
    const collected = sumInCurrency(inCurrency, currency, (i) => Number(i.amount_paid), (i) => i.currency)
    const pendingStatements = inCurrency.filter((i) => isPendingPaymentStatus(i.status)).length
    const issued = inCurrency.filter((i) => isFormalInvoiceIssued(i.status, i.invoice_number)).length
    const exposure = exposureQuery.data?.currency === currency ? exposureQuery.data : null
    return {
      currency,
      outstanding,
      outstandingHint: exposure
        ? [
            exposure.issuedOpen > 0 ? `Issued due ${formatMoney(exposure.issuedOpen, currency)}` : null,
            exposure.draftBilling > 0 ? `Draft ${formatMoney(exposure.draftBilling, currency)}` : null,
            exposure.unbilledTotal > 0
              ? `Unbilled ${formatMoney(exposure.unbilledTotal, currency)} (client rate)`
              : null,
          ]
            .filter(Boolean)
            .join(' · ') || 'No open billing or unbilled work in this currency'
        : undefined,
      collected,
      pendingStatements,
      issued,
      currencies: uniqueCurrencyCodes(invoices, (i) => i.currency),
    }
  }, [invoicesQuery.data, currencyFilter, exposureQuery.data])

  const invoices = invoicesQuery.data ?? []

  const payable = invoices.filter((i) => i.status === 'issued' || i.status === 'partially_paid')
  const selectedPayment = payable.find((i) => i.id === paymentInvoiceId)

  if (!hasPermission('billing.read')) {
    return <Alert variant="warning">You do not have permission to view billing.</Alert>
  }

  return (
    <div className="workspace-full">
      <Alert variant="info" className="mb-3">
        <strong>1. Issue billing</strong> (BILL-YYYY-MM-…) — client receives amount due · <strong>2. Pending payment</strong> until
        the client pays · <strong>3. Confirm client paid</strong> — CounselOne issues the <strong>invoice</strong> (INV ref)
        as the receipt for services. Both documents stay on one transaction.
      </Alert>
      {error ? <Alert variant="error">{error}</Alert> : null}
      {emailNotice ? <Alert variant="success">{emailNotice}</Alert> : null}

      <CurrencyFilter
        value={currencyFilter}
        currencies={stats.currencies}
        firmDefault={defaultCurrency}
        onChange={setCurrencyFilter}
        className="mb-3"
      />
      <p className="mb-3 text-xs text-muted">
        Issued billings show a {defaultCurrency} equivalent locked at issue date (rate stored on the invoice; it does not change).
      </p>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Outstanding"
          value={formatMoney(stats.outstanding, stats.currency)}
          hint={stats.outstandingHint}
          accent="gold"
        />
        <StatCard label="Collected" value={formatMoney(stats.collected, stats.currency)} accent="teal" />
        <StatCard label="Pending statements" value={String(stats.pendingStatements)} />
        <StatCard label="Issued (active)" value={String(stats.issued)} />
      </div>

      {view !== 'manual' && (hasPermission('billing.create') || hasPermission('billing.record_payment')) && (
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-border/60 bg-warm-ivory/30 py-4">
            <CardTitle className="text-base">Billing actions</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-6 p-4 lg:grid-cols-2 lg:gap-8 lg:p-6">
            {hasPermission('billing.create') ? (
              <div className="space-y-3">
                <p className="flex items-center gap-2 text-sm font-medium text-midnight-navy">
                  <Plus className="h-4 w-4 text-slate-teal" />
                  Draft billing from unbilled work
                </p>
                <Field label="Client">
                  <Select
                    value={resolvedClientContactId}
                    disabled={billingClientsQuery.isLoading && !clientOptions.length}
                    onChange={(e) => {
                      const id = e.target.value
                      clientFilterManualRef.current = Boolean(id)
                      setDraftClientContactId(id)
                      if (!id) {
                        clientFilterManualRef.current = false
                        return
                      }
                      if (draftMatterId) {
                        const m = (mattersQuery.data ?? []).find((x) => x.id === draftMatterId)
                        if (m && !matterMatchesClientContact(m, id)) setDraftMatterId('')
                      }
                    }}
                  >
                    <option value="">
                      {billingClientsQuery.isLoading ? 'Loading clients…' : 'All clients…'}
                    </option>
                    {clientOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                  {billingClientsQuery.isError ? (
                    <p className="mt-1 text-xs text-deep-burgundy">{(billingClientsQuery.error as Error).message}</p>
                  ) : null}
                  {!billingClientsQuery.isLoading && !clientOptions.length ? (
                    <p className="mt-1 text-xs text-muted">
                      No clients yet. Mark a contact as client under Contacts, or link a client on a matter.
                    </p>
                  ) : null}
                </Field>
                {mattersQuery.isError ? (
                  <Alert variant="error" className="text-sm">
                    Could not load matters: {(mattersQuery.error as Error).message}
                  </Alert>
                ) : null}
                {clientFilterShowsFallback ? (
                  <p className="text-xs text-muted">
                    No matters are linked to this client in CounselOne. Showing all firm matters so you can still
                    select one.
                  </p>
                ) : null}
                <Field label="Matter">
                  <MatterSelect
                    matters={mattersForSelect}
                    value={draftMatterId}
                    onChange={(id) => {
                      clientFilterManualRef.current = false
                      setDraftMatterId(id)
                    }}
                  />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Rate per hour">
                    <Input
                      type="number"
                      min="0.01"
                      step="0.01"
                      placeholder="e.g. 2500"
                      value={rateInputValue}
                      onChange={(e) => {
                        rateOverrideMatterIdRef.current = draftMatterId || null
                        setDraftRateOverride(true)
                        setDraftRate(e.target.value)
                      }}
                    />
                  </Field>
                  <Field label="Currency">
                    <CurrencySelect value={draftCurrency} onChange={setDraftCurrency} showSearch={false} />
                  </Field>
                </div>
                {draftBillingRateStatus.kind === 'loading' ? (
                  <p className="text-xs text-muted">Loading client and standard hourly rate…</p>
                ) : null}
                {draftBillingRateStatus.kind === 'error' ? (
                  <Alert variant="error" className="text-sm">
                    {draftBillingRateStatus.message.includes('default_hourly_rate') ||
                    draftBillingRateStatus.message.includes('get_matter_client_billing_defaults')
                      ? 'Apply migrations 20261218160000_client_hourly_rate_time_billing.sql and 20261218190000_get_matter_client_billing_defaults.sql on Supabase, then refresh.'
                      : draftBillingRateStatus.message}
                  </Alert>
                ) : null}
                {draftBillingRateStatus.kind === 'no_client' ? (
                  <Alert variant="warning" className="text-sm">
                    This matter has no client contact linked. Add a client on the matter overview, then select the matter
                    again.
                  </Alert>
                ) : null}
                {draftBillingRateStatus.kind === 'no_rate' && selectedDraftTimeEntryIds.length > 0 ? (
                  <Alert variant="warning" className="text-sm">
                    This client has no standard hourly rate saved. Set one under Contacts → Billing settings, or enter a
                    rate above for this draft only.
                  </Alert>
                ) : null}
                <label className="flex h-10 items-center gap-2 rounded-md border border-border bg-surface px-3 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-midnight-navy"
                    checked={draftVat}
                    onChange={(e) => setDraftVat(e.target.checked)}
                  />
                  Include 12% VAT
                </label>
                {draftMatterId ? (
                  <div className="space-y-3">
                    <IncludeUnbilledTimeSection
                      rows={(unbilledQuery.data ?? []).filter(
                        (t) => !unbilledMatterFilter || t.matter_id === unbilledMatterFilter,
                      )}
                      matterOptions={mattersForSelect}
                      matterFilter={unbilledMatterFilter}
                      onMatterFilterChange={setUnbilledMatterFilter}
                      dateFrom={unbilledDateFrom}
                      dateTo={unbilledDateTo}
                      onDateFromChange={setUnbilledDateFrom}
                      onDateToChange={setUnbilledDateTo}
                      ratePerHour={effectiveDraftRate}
                      currency={normalizeCurrencyCode(draftCurrency)}
                      selectedIds={selectedDraftTimeEntryIds}
                      onToggle={(id, checked) => {
                        setSelectedDraftTimeEntryIds((prev) =>
                          checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((x) => x !== id),
                        )
                      }}
                      onSelectAll={(checked) => {
                        const visible = (unbilledQuery.data ?? []).filter(
                          (t) => !unbilledMatterFilter || t.matter_id === unbilledMatterFilter,
                        )
                        setSelectedDraftTimeEntryIds(checked ? visible.map((t) => t.id) : [])
                      }}
                    />
                    <IncludeExpensesSection
                      matterLabel={formatMatterBrief((mattersQuery.data ?? []).find((m) => m.id === draftMatterId))}
                      currency={normalizeCurrencyCode(draftCurrency)}
                      rows={unbilledExpensesQuery.data ?? []}
                      selectedIds={selectedDraftExpenseIds}
                      onToggle={(id, checked) => {
                        setSelectedDraftExpenseIds((prev) =>
                          checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((x) => x !== id),
                        )
                      }}
                      onSelectAll={(checked) => {
                        const cur = normalizeCurrencyCode(draftCurrency)
                        const eligible = (unbilledExpensesQuery.data ?? []).filter(
                          (e) => normalizeCurrencyCode(e.currency) === cur,
                        )
                        setSelectedDraftExpenseIds(checked ? eligible.map((e) => e.id) : [])
                      }}
                    />
                  <div className="rounded-lg border border-border/70 bg-warm-ivory/40 px-3 py-2 text-sm">
                    <p className="text-xs text-muted">
                      {selectedDraftTimeEntryIds.length} time entries ({Math.round(draftPreview.hours * 60)} min) ·{' '}
                      {selectedDraftExpenseIds.length} expense(s) selected
                    </p>
                    <dl className="mt-1 space-y-0.5 tabular-nums">
                      <div className="flex justify-between">
                        <dt className="text-muted">Time ({Math.round(draftPreview.hours * 60)} min @ rate / hr)</dt>
                        <dd>{formatMoney(draftPreview.timeAmount, draftPreview.cur)}</dd>
                      </div>
                      {draftPreview.expenseAmount > 0 ? (
                        <div className="flex justify-between">
                          <dt className="text-muted">Expenses</dt>
                          <dd>{formatMoney(draftPreview.expenseAmount, draftPreview.cur)}</dd>
                        </div>
                      ) : null}
                      {draftVat ? (
                        <div className="flex justify-between">
                          <dt className="text-muted">VAT 12%</dt>
                          <dd>{formatMoney(draftPreview.vat, draftPreview.cur)}</dd>
                        </div>
                      ) : null}
                      <div className="flex justify-between border-t border-border/60 pt-1 font-semibold text-midnight-navy">
                        <dt>Total</dt>
                        <dd>{formatMoney(draftPreview.total, draftPreview.cur)}</dd>
                      </div>
                    </dl>
                  </div>
                  </div>
                ) : (
                  <p className="text-xs text-muted">Select a matter to load unbilled time and approved expenses.</p>
                )}
                <Button type="button" className="w-full" loading={busy} onClick={() => void createDraft()}>
                  Create draft billing
                </Button>
              </div>
            ) : null}

            {hasPermission('billing.record_payment') ? (
              <div className="space-y-3 lg:border-l lg:border-border/60 lg:pl-8">
                <p className="flex items-center gap-2 text-sm font-medium text-midnight-navy">
                  <Wallet className="h-4 w-4 text-muted-gold" />
                  Record payment
                </p>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_8rem_auto]">
                  <Field label="Invoice">
                    <Select value={paymentInvoiceId} onChange={(e) => setPaymentInvoiceId(e.target.value)}>
                      <option value="">Select issued invoice…</option>
                      {payable.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.invoice_number} — {formatMoney(Number(i.total) - Number(i.amount_paid), i.currency)} due
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Amount">
                    <Input
                      type="number"
                      min="0.01"
                      step="0.01"
                      placeholder={selectedPayment ? (Number(selectedPayment.total) - Number(selectedPayment.amount_paid)).toFixed(2) : '0.00'}
                      value={paymentAmount}
                      onChange={(e) => setPaymentAmount(e.target.value)}
                    />
                  </Field>
                  <div className="flex items-end">
                    <Button type="button" className="w-full" loading={busy} onClick={() => void recordPayment()}>
                      Apply payment
                    </Button>
                  </div>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}

      {view === 'manual' ? (
        hasPermission('billing.create') ? (
          <div className="mt-6">
            <ManualBillingForm
              firmId={firmId}
              defaultCurrency={defaultCurrency}
              onCreated={async (invoiceId, issueNow) => {
                await queryClient.invalidateQueries({ queryKey: ['invoices', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['firm-billing-exposure', firmId] })
                await queryClient.invalidateQueries({ queryKey: ['firm-finance-invoices', firmId] })
                await queryClient.invalidateQueries({ queryKey: ['expenses', firmId] })
                await queryClient.invalidateQueries({ queryKey: ['unbilled-expenses', firmId] })
                await queryClient.invalidateQueries({ queryKey: ['unbilled-expenses-manual', firmId] })
                if (issueNow) void issueBillingThenCompose(invoiceId)
              }}
            />
          </div>
        ) : (
          <Alert variant="warning" className="mt-6">
            Your role does not have permission to create invoices (billing.create). Ask the firm owner to grant it
            under Settings → Roles.
          </Alert>
        )
      ) : hasPermission('billing.create') ? (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-warm-ivory/40 px-4 py-3">
          <p className="text-sm text-midnight-navy">
            Billing a fixed fee, a monthly retainer or custom charges without time entries?
          </p>
          <Button type="button" variant="secondary" size="sm" onClick={() => onSwitchView?.('manual')}>
            <Plus className="h-4 w-4" /> Create manual billing
          </Button>
        </div>
      ) : null}

      <Card className="overflow-hidden">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-border/60 py-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <BadgeDollarSign className="h-5 w-5 text-muted-gold" />
            Billing
          </CardTitle>
          <span className="text-xs text-muted">{invoices.length} total</span>
        </CardHeader>
        <CardContent className="p-0">
          {invoicesQuery.isLoading ? (
            <p className="p-6 text-sm text-muted">Loading…</p>
          ) : !invoices.length ? (
            <div className="p-6">
              <EmptyState
                icon={FileText}
                title="No billing records yet"
                description="Generate billing from unbilled work — pending payment first, then the formal invoice."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Billing</th>
                    <th>Matter</th>
                    <th>Status</th>
                    <th className="text-right">Total</th>
                    <th className="text-right">Paid</th>
                    <th className="text-right">Outstanding</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => {
                    const outstanding = Number(inv.total) - Number(inv.amount_paid)
                    const fxLock = billingFxLockFromInvoice(inv)
                    return (
                      <tr key={inv.id}>
                        <td className="font-medium text-midnight-navy">
                          {billingReferenceDisplay(inv)}
                          {isLegacyUnpaidDirectInvoice(inv) ? (
                            <span className="mt-0.5 block text-xs font-normal text-warning">
                              Legacy {inv.invoice_number} — use Assign billing number
                            </span>
                          ) : null}
                          {inv.billing_statement_number?.trim() && inv.invoice_number?.trim() ? (
                            <span className="mt-0.5 block text-xs font-normal text-muted">
                              Receipt {inv.invoice_number}
                            </span>
                          ) : null}
                        </td>
                        <td className="max-w-xs text-sm text-midnight-navy">
                          {formatMatterBrief(inv.matters)}
                        </td>
                        <td>
                          <Badge className={statusBadgeClass(inv.status)}>
                            {isLegacyUnpaidDirectInvoice(inv)
                              ? 'Needs billing ref'
                              : statusDisplayLabel(inv.status, { context: 'billing' })}
                          </Badge>
                        </td>
                        <td className="max-w-[9.5rem] text-right text-sm font-semibold leading-snug tabular-nums sm:max-w-none">
                          <BillingAmountDual
                            amount={Number(inv.total)}
                            currency={inv.currency}
                            locked={fxLock}
                          />
                        </td>
                        <td className="max-w-[9.5rem] text-right text-sm tabular-nums leading-snug text-muted sm:max-w-none">
                          <BillingAmountDual
                            amount={Number(inv.amount_paid)}
                            currency={inv.currency}
                            locked={fxLock}
                            secondaryClassName="text-muted/80 font-normal"
                          />
                        </td>
                        <td className="max-w-[9.5rem] text-right text-sm tabular-nums leading-snug sm:max-w-none">
                          {outstanding > 0 && !isPendingPaymentStatus(inv.status) && inv.status !== 'draft' ? (
                            <BillingAmountDual
                              amount={outstanding}
                              currency={inv.currency}
                              locked={fxLock}
                              className="font-medium text-warning"
                              secondaryClassName="font-normal text-warning/80"
                            />
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td className="text-right">
                          <div className="flex flex-wrap justify-end gap-2">
                            {inv.status === 'draft' && hasPermission('billing.create') ? (
                              <>
                                <label className="flex items-center gap-1.5 text-xs text-midnight-navy">
                                  <input
                                    type="checkbox"
                                    className="size-4 accent-midnight-navy"
                                    checked={Number(inv.tax_amount) > 0}
                                    onChange={(e) => void toggleDraftVat(inv.id, e.target.checked)}
                                  />
                                  VAT 12%
                                </label>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  loading={busy}
                                  onClick={() => void discardDraft(inv.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" /> Delete draft
                                </Button>
                              </>
                            ) : null}
                            {inv.status === 'draft' && hasPermission('billing.issue') ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                loading={busy}
                                onClick={() => void issueBillingThenCompose(inv.id)}
                              >
                                Issue billing &amp; email
                              </Button>
                            ) : null}
                            {isPendingPaymentStatus(inv.status) ? (
                              <>
                                <Button type="button" size="sm" variant="ghost" onClick={() => void downloadStatementPdf(inv.id)}>
                                  Billing PDF
                                </Button>
                                {hasPermission('billing.issue') ? (
                                  <>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      loading={busy}
                                      onClick={() => void openBillingCompose(inv.id, 'billing_statement')}
                                    >
                                      <Mail className="mr-1 h-3.5 w-3.5" aria-hidden />
                                      Compose email
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      loading={busy}
                                      onClick={() => void openBillingCompose(inv.id, 'billing_statement')}
                                    >
                                      Send billing email
                                    </Button>
                                  </>
                                ) : null}
                                {(hasPermission('billing.record_payment') || hasPermission('billing.issue')) ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    loading={busy}
                                    onClick={() => void openClientPaidCompose(inv.id)}
                                  >
                                    Client paid — email
                                  </Button>
                                ) : null}
                              </>
                            ) : null}
                            {isStatementPaidReadyForInvoice(inv.status) && !inv.invoice_number && hasPermission('billing.issue') ? (
                              <Button type="button" size="sm" variant="secondary" onClick={() => openIssueRecipients(inv.id)}>
                                Issue invoice
                              </Button>
                            ) : null}
                            {isLegacyUnpaidDirectInvoice(inv) && hasPermission('billing.issue') ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                loading={busy}
                                onClick={() => void assignLegacyBsNumber(inv.id)}
                              >
                                Assign BILL number
                              </Button>
                            ) : null}
                            {isFormalInvoiceIssued(inv.status, inv.invoice_number) &&
                            !isLegacyUnpaidDirectInvoice(inv) ? (
                              <>
                                <Button type="button" size="sm" variant="ghost" onClick={() => void downloadStatementPdf(inv.id)}>
                                  Billing PDF
                                </Button>
                                {inv.billing_statement_number?.trim() ? (
                                  <Button type="button" size="sm" variant="ghost" onClick={() => void downloadPdf(inv.id)}>
                                    Receipt PDF
                                  </Button>
                                ) : null}
                                {hasPermission('billing.issue') ? (
                                  <>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      loading={busy}
                                      onClick={() => void openBillingCompose(inv.id, 'billing_statement')}
                                    >
                                      <Mail className="mr-1 h-3.5 w-3.5" aria-hidden />
                                      Compose email
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      loading={busy}
                                      onClick={() => void openBillingCompose(inv.id, 'billing_statement')}
                                    >
                                      Send billing email
                                    </Button>
                                  </>
                                ) : null}
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <p className="text-xs text-muted">
        Billing emails attach a PDF matching Billing PDF layout. Compose to edit the message before sending.
        Emails send when Resend Edge secrets are set (otherwise they stay in the outbox).
      </p>

      <DraftBillingCreatedModal summary={draftCreatedSummary} onClose={() => setDraftCreatedSummary(null)} />

      {composeInvoiceId ? (
        <BillingEmailComposeDialog
          open
          firmId={firmId}
          invoiceId={composeInvoiceId}
          billingRef={composeBillingRef}
          initialKind={composeEmailKind}
          onCancel={() => setComposeInvoiceId(null)}
          onSend={(payload) => submitBillingComposeEmail(composeInvoiceId, payload)}
        />
      ) : null}

      {recipientInvoiceId ? (
        <InvoiceRecipientDialog
          open
          firmId={firmId}
          invoiceId={recipientInvoiceId}
          title={
            recipientMode === 'confirm_paid'
              ? 'Client paid — issue invoice (receipt)'
              : recipientMode === 'issue'
                ? 'Issue invoice'
                : 'Send invoice email'
          }
          confirmLabel={
            recipientMode === 'confirm_paid'
              ? 'Confirm paid & send invoice'
              : recipientMode === 'issue'
                ? 'Issue & send'
                : 'Send'
          }
          onCancel={() => setRecipientInvoiceId(null)}
          onConfirm={async (ids) => {
            if (recipientMode === 'confirm_paid') {
              await markPaidWithRecipients(recipientInvoiceId, ids)
            } else if (recipientMode === 'issue') {
              await issueWithRecipients(recipientInvoiceId, ids)
            } else {
              await resendWithRecipients(recipientInvoiceId, ids)
            }
            setRecipientInvoiceId(null)
          }}
        />
      ) : null}
    </div>
  )
}

function statusBadgeClass(status: string) {
  switch (status) {
    case 'pending':
    case 'pending_payment':
      return 'border-warning/40 bg-warning/10 text-warning'
    case 'statement_paid':
      return 'border-success/30 bg-success/10 text-success'
    case 'paid':
      return 'border-success/40 bg-success/10 text-success'
    case 'partially_paid':
      return 'border-warning/40 bg-warning/10 text-warning'
    case 'issued':
      return 'border-slate-teal/30 bg-slate-teal/10 text-slate-teal'
    case 'void':
      return 'bg-warm-ivory text-muted'
    default:
      return ''
  }
}

function StatCard({
  label,
  value,
  hint,
  accent,
}: {
  label: string
  value: string
  hint?: string
  accent?: 'teal' | 'gold'
}) {
  return (
    <div
      className={cn(
        'rounded-[var(--radius-panel)] border border-border/80 bg-surface px-5 py-4 shadow-(--shadow-card)',
        accent === 'teal' && 'border-l-4 border-l-slate-teal',
        accent === 'gold' && 'border-l-4 border-l-muted-gold',
      )}
    >
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-midnight-navy tabular-nums">{value}</p>
      {hint ? <p className="mt-2 text-[11px] leading-snug text-muted">{hint}</p> : null}
    </div>
  )
}

type UnbilledExpenseRow = {
  id: string
  description: string
  vendor: string | null
  expense_date: string
  amount: number
  currency: string
  categoryName?: string | null
}

type UnbilledTimeRow = {
  id: string
  matter_id: string
  entry_date: string
  duration_minutes: number
  description: string | null
  recorderName: string
  matterLabel: string
}

function IncludeUnbilledTimeSection({
  rows,
  matterOptions,
  matterFilter,
  onMatterFilterChange,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  ratePerHour,
  currency,
  selectedIds,
  onToggle,
  onSelectAll,
}: {
  rows: UnbilledTimeRow[]
  matterOptions: MatterOption[]
  matterFilter: string
  onMatterFilterChange: (id: string) => void
  dateFrom: string
  dateTo: string
  onDateFromChange: (v: string) => void
  onDateToChange: (v: string) => void
  ratePerHour: number
  currency: string
  selectedIds: string[]
  onToggle: (id: string, checked: boolean) => void
  onSelectAll: (checked: boolean) => void
}) {
  const effectiveRate = Number.isFinite(ratePerHour) && ratePerHour > 0 ? ratePerHour : 0
  const allSelected = rows.length > 0 && rows.every((t) => selectedIds.includes(t.id))
  const selectedMinutes = rows.filter((t) => selectedIds.includes(t.id)).reduce((s, t) => s + t.duration_minutes, 0)
  const selectedHours = selectedMinutes / 60
  const selectedTotal =
    effectiveRate > 0 ? Math.round(selectedHours * effectiveRate * 100) / 100 : 0

  if (!rows.length && !dateFrom && !dateTo) {
    return <p className="text-xs text-muted">No unbilled billable time for this matter.</p>
  }

  return (
    <div className="space-y-2 rounded-lg border border-border/70 bg-warm-ivory/25 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-midnight-navy">Unbilled time entries</p>
        <label className="flex items-center gap-2 text-xs text-midnight-navy">
          <input
            type="checkbox"
            className="size-4 accent-midnight-navy"
            checked={allSelected}
            disabled={!rows.length}
            onChange={(e) => onSelectAll(e.target.checked)}
          />
          Select all eligible
        </label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label className="text-[10px] uppercase tracking-wide text-muted">Matter</Label>
          <Select className="mt-1 h-9" value={matterFilter} onChange={(e) => onMatterFilterChange(e.target.value)}>
            <option value="">All matters in list</option>
            {matterOptions.map((m) => (
              <option key={m.id} value={m.id}>
                {formatMatterBrief(m)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label className="text-[10px] uppercase tracking-wide text-muted">From date</Label>
          <Input type="date" className="mt-1 h-9" value={dateFrom} onChange={(e) => onDateFromChange(e.target.value)} />
        </div>
        <div>
          <Label className="text-[10px] uppercase tracking-wide text-muted">To date</Label>
          <Input type="date" className="mt-1 h-9" value={dateTo} onChange={(e) => onDateToChange(e.target.value)} />
        </div>
        <div className="flex flex-col justify-end text-xs text-muted sm:col-span-2 lg:col-span-1">
          <span>
            Selected: {selectedMinutes} min
            {effectiveRate > 0 ? ` · ${formatMoney(selectedTotal, currency)}` : ' · set hourly rate above'}
          </span>
        </div>
      </div>
      {!rows.length ? (
        <p className="text-xs text-muted">No entries match the current filters.</p>
      ) : (
        <div className="overflow-x-auto rounded-md border border-border/60 bg-surface/80">
          <table className="data-table text-sm">
            <thead>
              <tr>
                <th className="w-10" aria-label="Select" />
                <th>Date</th>
                <th>Matter</th>
                <th>Activity</th>
                <th>Recorded by</th>
                <th className="text-right">Minutes</th>
                <th className="text-right">Rate / hr</th>
                <th className="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => {
                const lineTotal =
                  effectiveRate > 0
                    ? Math.round((t.duration_minutes / 60) * effectiveRate * 100) / 100
                    : 0
                const checked = selectedIds.includes(t.id)
                return (
                  <tr key={t.id}>
                    <td>
                      <input
                        type="checkbox"
                        className="size-4 accent-midnight-navy"
                        checked={checked}
                        onChange={(e) => onToggle(t.id, e.target.checked)}
                      />
                    </td>
                    <td className="whitespace-nowrap">{t.entry_date}</td>
                    <td className="max-w-[12rem] truncate text-xs">{t.matterLabel}</td>
                    <td className="max-w-md">{t.description || 'Professional time'}</td>
                    <td className="whitespace-nowrap text-muted">{t.recorderName}</td>
                    <td className="text-right tabular-nums">{t.duration_minutes}</td>
                    <td className="text-right tabular-nums">
                      {effectiveRate > 0 ? formatMoney(effectiveRate, currency) : '—'}
                    </td>
                    <td className="text-right font-medium tabular-nums">
                      {effectiveRate > 0 ? formatMoney(lineTotal, currency) : '—'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-[10px] text-muted">
        {timeBillingStatusLabel({ billable: true, invoice_line_id: null })} · Rate changes above apply to all selected
        entries on this draft.
      </p>
    </div>
  )
}

function IncludeExpensesSection({
  matterLabel,
  currency,
  rows,
  selectedIds,
  onToggle,
  onSelectAll,
}: {
  matterLabel: string
  currency: string
  rows: UnbilledExpenseRow[]
  selectedIds: string[]
  onToggle: (id: string, checked: boolean) => void
  onSelectAll: (checked: boolean) => void
}) {
  const eligible = rows.filter((e) => normalizeCurrencyCode(e.currency) === currency)
  const allSelected = eligible.length > 0 && eligible.every((e) => selectedIds.includes(e.id))
  if (!rows.length) {
    return (
      <p className="text-xs text-muted">No approved unbilled expenses for this matter.</p>
    )
  }
  return (
    <div className="space-y-2 rounded-lg border border-border/70 bg-warm-ivory/25 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-midnight-navy">Include expenses &amp; disbursements</p>
        <label className="flex items-center gap-2 text-xs text-midnight-navy">
          <input
            type="checkbox"
            className="size-4 accent-midnight-navy"
            checked={allSelected}
            onChange={(e) => onSelectAll(e.target.checked)}
          />
          Select all eligible
        </label>
      </div>
      <ul className="divide-y divide-border/60 rounded-md border border-border/60 bg-surface/80">
        {rows.map((e) => {
          const expenseCur = normalizeCurrencyCode(e.currency)
          const currencyMatch = expenseCur === currency
          const checked = selectedIds.includes(e.id)
          return (
            <li key={e.id} className="grid gap-2 px-3 py-2 text-sm sm:grid-cols-[1fr_auto]">
              <label className={`flex min-w-0 cursor-pointer items-start gap-2 ${currencyMatch ? '' : 'opacity-60'}`}>
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 accent-midnight-navy"
                  checked={checked && currencyMatch}
                  disabled={!currencyMatch}
                  onChange={(ev) => onToggle(e.id, ev.target.checked)}
                />
                <span className="min-w-0">
                  <span className="font-medium text-midnight-navy">{e.description}</span>
                  {e.vendor ? <span className="block text-xs text-muted">{e.vendor}</span> : null}
                  <span className="mt-0.5 block text-xs text-muted">
                    {matterLabel} · {e.expense_date}
                    {e.categoryName ? ` · ${e.categoryName}` : ''}
                  </span>
                  <span className="block text-[10px] uppercase tracking-wide text-muted">
                    {expenseBillingStatusLabel({
                      billable: true,
                      status: 'approved',
                      invoice_line_id: null,
                      paid_on: null,
                    })}
                  </span>
                  {!currencyMatch ? (
                    <span className="block text-xs text-amber-800/90">
                      Currency {expenseCur} — switch billing currency to include
                    </span>
                  ) : null}
                </span>
              </label>
              <span className="shrink-0 self-center font-semibold tabular-nums text-midnight-navy">
                {formatMoney(Number(e.amount), expenseCur)}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <Label className="mb-1.5 text-xs uppercase tracking-wide text-muted">{label}</Label>
      {children}
    </div>
  )
}