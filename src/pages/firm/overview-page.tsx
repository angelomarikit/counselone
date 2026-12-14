import { useMemo, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { BadgeDollarSign, Briefcase, Clock, Receipt, Timer, UserPlus, Users, type LucideIcon } from 'lucide-react'
import { CurrencyFilter } from '@/components/ui/currency-filter'
import { normalizeCurrencyCode } from '@/lib/currencies'
import { sumInCurrency } from '@/lib/currency-aggregate'
import { formatMoney } from '@/lib/money'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { useFirm } from '@/features/firms/firm-provider'
import { Alert } from '@/components/ui/alert'
import { supabase } from '@/lib/supabase'

const CHART_COLORS = {
  navy: '#172B3A',
  gold: '#B89A62',
  teal: '#344B50',
  navySoft: 'rgba(23, 43, 58, 0.65)',
  goldSoft: 'rgba(184, 154, 98, 0.75)',
  tealSoft: 'rgba(52, 75, 80, 0.55)',
}

const STATUS_COLORS: Record<string, string> = {
  draft: '#9ca3af',
  active: CHART_COLORS.navy,
  on_hold: CHART_COLORS.gold,
  closed: CHART_COLORS.teal,
  archived: '#c4bcb0',
}

type OverviewData = {
  activeMatters: number
  contacts: number
  openLeads: number
  loadError: string | null
  activityByMonth: { month: string; matters: number; inquiries: number }[]
  mattersByStatus: { name: string; value: number; key: string }[]
  financialPreview: { month: string; revenue: number; expenses: number }[]
  outstandingAmount: number | null
  unbilledAmount: number | null
  billingIssuedAmount: number | null
  paidWithInvoiceAmount: number | null
  billingIssuedCount: number
  paidWithInvoiceCount: number
  financialCurrencies: string[]
  expenseInReviewCount: number | null
  expenseReadyToBillAmount: number | null
}

function isBillingIssuedToClient(row: {
  status: string
  billing_statement_number?: string | null
}) {
  if (row.status === 'draft' || row.status === 'void') return false
  if (row.billing_statement_number?.trim()) return true
  return row.status === 'pending_payment' || row.status === 'pending' || row.status === 'statement_paid'
}

function isPaidWithFormalInvoice(row: {
  status: string
  invoice_number?: string | null
  amount_paid: number
  total: number
}) {
  if (!row.invoice_number?.trim()) return false
  if (row.status === 'paid') return true
  return Number(row.amount_paid) > 0
}

function lastSixMonthKeys(): string[] {
  const out: string[] = []
  const now = new Date()
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }
  return out
}

function formatMonthLabel(ym: string) {
  const parts = ym.split('-').map(Number)
  const y = parts[0] ?? 0
  const m = parts[1] ?? 1
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'short' })
}

export function OverviewPage() {
  const { firmId } = useParams<{ firmId: string }>()
  const { firm, hasPermission, canAccessExpenseApproval } = useFirm()
  const canBilling = hasPermission('billing.read')
  const canTime = hasPermission('time.read')
  const canExpense = hasPermission('expense.read')
  const canCashbook = hasPermission('cashbook.read')
  const defaultCurrency = normalizeCurrencyCode(firm?.default_currency)
  const [currencyFilter, setCurrencyFilter] = useState(defaultCurrency)

  const statsQuery = useQuery({
    queryKey: ['overview-dashboard', firmId, currencyFilter, canBilling, canTime, canExpense, canCashbook],
    enabled: Boolean(firmId && hasPermission('dashboard.read')),
    queryFn: async (): Promise<OverviewData> => {
      const currency = normalizeCurrencyCode(currencyFilter)
      const financialCurrencies = new Set<string>([currency])
      const countFor = (res: { count: number | null; error: { message: string } | null }) =>
        res.error ? 0 : (res.count ?? 0)

      const [activeMatters, contacts, openLeads, mattersRows, leadsRows] = await Promise.all([
        supabase
          .from('matters')
          .select('id', { count: 'exact', head: true })
          .eq('firm_id', firmId!)
          .in('status', ['draft', 'active', 'on_hold']),
        supabase
          .from('contacts')
          .select('id', { count: 'exact', head: true })
          .eq('firm_id', firmId!)
          .is('archived_at', null),
        supabase
          .from('leads')
          .select('id', { count: 'exact', head: true })
          .eq('firm_id', firmId!)
          .neq('status', 'converted'),
        supabase.from('matters').select('status, created_at').eq('firm_id', firmId!),
        supabase.from('leads').select('created_at').eq('firm_id', firmId!),
      ])

      const loadError =
        activeMatters.error?.message ??
        contacts.error?.message ??
        openLeads.error?.message ??
        mattersRows.error?.message ??
        null

      const monthKeys = lastSixMonthKeys()
      const activityMap = new Map(monthKeys.map((k) => [k, { matters: 0, inquiries: 0 }]))

      for (const row of mattersRows.data ?? []) {
        const d = new Date(row.created_at)
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
        if (activityMap.has(key)) activityMap.get(key)!.matters += 1
      }
      for (const row of leadsRows.data ?? []) {
        const d = new Date(row.created_at)
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
        if (activityMap.has(key)) activityMap.get(key)!.inquiries += 1
      }

      const activityByMonth = monthKeys.map((k) => ({
        month: formatMonthLabel(k),
        matters: activityMap.get(k)!.matters,
        inquiries: activityMap.get(k)!.inquiries,
      }))

      const statusCount = new Map<string, number>()
      for (const row of mattersRows.data ?? []) {
        statusCount.set(row.status, (statusCount.get(row.status) ?? 0) + 1)
      }
      const mattersByStatus = Array.from(statusCount.entries()).map(([key, value]) => ({
        key,
        name: key.replaceAll('_', ' '),
        value,
      }))

      const financialMap = new Map(monthKeys.map((k) => [k, { revenue: 0, expenses: 0 }]))

      if (canCashbook) {
        const since = monthKeys[0] ? `${monthKeys[0]}-01` : undefined
        const { data: cbRows } = await supabase
          .from('cashbook_entries')
          .select('entry_date, kind, amount, currency')
          .eq('firm_id', firmId!)
          .gte('entry_date', since ?? '2000-01-01')
        for (const row of cbRows ?? []) {
          financialCurrencies.add(normalizeCurrencyCode(row.currency))
          if (normalizeCurrencyCode(row.currency) !== currency) continue
          const d = new Date(row.entry_date)
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
          if (!financialMap.has(key)) continue
          const bucket = financialMap.get(key)!
          const amt = Number(row.amount)
          if (row.kind === 'receipt') bucket.revenue += amt
          else if (row.kind === 'disbursement') bucket.expenses += amt
        }
      }

      const financialPreview = monthKeys.map((k) => ({
        month: formatMonthLabel(k),
        revenue: financialMap.get(k)!.revenue,
        expenses: financialMap.get(k)!.expenses,
      }))

      let expenseInReviewCount: number | null = null
      let expenseReadyToBillAmount: number | null = null

      if (canExpense) {
        const { data: expenseStatusRows, error: expenseStatusErr } = await supabase
          .from('expenses')
          .select('amount, currency, status, billable, invoice_line_id')
          .eq('firm_id', firmId!)
        if (!expenseStatusErr && expenseStatusRows) {
          for (const r of expenseStatusRows) financialCurrencies.add(normalizeCurrencyCode(r.currency))
          expenseInReviewCount = expenseStatusRows.filter((r) => r.status === 'submitted' || r.status === 'draft').length
          const readyRows = expenseStatusRows.filter(
            (r) => r.billable && r.status === 'approved' && !r.invoice_line_id,
          )
          expenseReadyToBillAmount = sumInCurrency(
            readyRows,
            currency,
            (r) => Number(r.amount),
            (r) => r.currency,
          )
        }
      }

      let outstandingAmount: number | null = null
      let unbilledAmount: number | null = null
      let billingIssuedAmount: number | null = null
      let paidWithInvoiceAmount: number | null = null
      let billingIssuedCount = 0
      let paidWithInvoiceCount = 0
      if (canBilling) {
        const { data: invRows, error: invErr } = await supabase
          .from('invoices')
          .select('total, amount_paid, currency, status, billing_statement_number, invoice_number')
          .eq('firm_id', firmId!)
          .neq('status', 'draft')
          .neq('status', 'void')
        if (!invErr) {
          const rows = invRows ?? []
          for (const r of rows) financialCurrencies.add(normalizeCurrencyCode(r.currency))

          const outstandingRows = rows.filter((r) =>
            ['issued', 'partially_paid', 'pending_payment', 'pending'].includes(r.status),
          )
          outstandingAmount = sumInCurrency(
            outstandingRows,
            currency,
            (r) => Math.max(Number(r.total) - Number(r.amount_paid), 0),
            (r) => r.currency,
          )

          const billingIssuedRows = rows.filter(isBillingIssuedToClient)
          billingIssuedAmount = sumInCurrency(
            billingIssuedRows,
            currency,
            (r) => Number(r.total),
            (r) => r.currency,
          )
          billingIssuedCount = billingIssuedRows.length

          const paidRows = rows.filter(isPaidWithFormalInvoice)
          paidWithInvoiceAmount = sumInCurrency(
            paidRows,
            currency,
            (r) => Number(r.amount_paid),
            (r) => r.currency,
          )
          paidWithInvoiceCount = paidRows.length
        }
      }

      if (canTime || canExpense) {
        let sum = 0
        if (canTime) {
          const { data: teRows, error: teErr } = await supabase
            .from('time_entries')
            .select('amount, currency')
            .eq('firm_id', firmId!)
            .eq('billable', true)
            .is('invoice_line_id', null)
          if (!teErr && teRows?.length) {
            for (const r of teRows) financialCurrencies.add(normalizeCurrencyCode(r.currency))
            sum += sumInCurrency(teRows, currency, (r) => Number(r.amount), (r) => r.currency)
          }
        }
        if (canExpense) {
          const { data: exRows, error: exErr } = await supabase
            .from('expenses')
            .select('amount, currency')
            .eq('firm_id', firmId!)
            .eq('billable', true)
            .eq('status', 'approved')
            .is('invoice_line_id', null)
          if (!exErr && exRows?.length) {
            for (const r of exRows) financialCurrencies.add(normalizeCurrencyCode(r.currency))
            sum += sumInCurrency(exRows, currency, (r) => Number(r.amount), (r) => r.currency)
          }
        }
        if (canTime || canExpense) {
          unbilledAmount = sum
        }
      }

      return {
        activeMatters: countFor(activeMatters),
        contacts: countFor(contacts),
        openLeads: countFor(openLeads),
        loadError,
        activityByMonth,
        mattersByStatus,
        financialPreview,
        outstandingAmount,
        unbilledAmount,
        billingIssuedAmount,
        paidWithInvoiceAmount,
        billingIssuedCount,
        paidWithInvoiceCount,
        financialCurrencies: [...financialCurrencies].sort(),
        expenseInReviewCount,
        expenseReadyToBillAmount,
      }
    },
  })

  const loading = statsQuery.isLoading
  const data = statsQuery.data
  const currency = normalizeCurrencyCode(currencyFilter)
  const outstandingLabel =
    data?.outstandingAmount != null ? formatMoney(data.outstandingAmount, currency) : loading ? '—' : '—'
  const outstandingHint =
    data?.outstandingAmount != null
      ? [
          'Balance due on open billing',
          data.unbilledAmount != null
            ? `Unbilled work ${formatMoney(data.unbilledAmount, currency)} (time + approved expenses)`
            : null,
        ]
          .filter(Boolean)
          .join(' · ')
      : 'Requires billing.read'
  const billingIssuedLabel =
    data?.billingIssuedAmount != null ? formatMoney(data.billingIssuedAmount, currency) : loading ? '—' : '—'
  const billingIssuedHint =
    data?.billingIssuedAmount != null
      ? data.billingIssuedCount > 0
        ? `${data.billingIssuedCount} billing statement${data.billingIssuedCount === 1 ? '' : 's'} issued (BILL ref)`
        : 'No billing statements issued yet'
      : 'Requires billing.read'
  const paidLabel =
    data?.paidWithInvoiceAmount != null ? formatMoney(data.paidWithInvoiceAmount, currency) : loading ? '—' : '—'
  const paidHint =
    data?.paidWithInvoiceAmount != null
      ? data.paidWithInvoiceCount > 0
        ? `${data.paidWithInvoiceCount} formal invoice${data.paidWithInvoiceCount === 1 ? '' : 's'} with client payment`
        : 'No client payments received yet'
      : 'Requires billing.read'
  const hasActivity = useMemo(
    () => (data?.activityByMonth ?? []).some((m) => m.matters > 0 || m.inquiries > 0),
    [data?.activityByMonth],
  )
  const hasCashChart = useMemo(
    () => (data?.financialPreview ?? []).some((m) => m.revenue > 0 || m.expenses > 0),
    [data?.financialPreview],
  )
  const expenseCardValue =
    canExpense && data?.expenseInReviewCount != null ? String(data.expenseInReviewCount) : loading ? '—' : '—'
  const expenseCardHint =
    canExpense && data?.expenseReadyToBillAmount != null
      ? [
          `${data.expenseInReviewCount ?? 0} draft or in review`,
          data.expenseReadyToBillAmount > 0
            ? `${formatMoney(data.expenseReadyToBillAmount, currency)} ready to bill`
            : 'Nothing approved to bill yet',
        ].join(' · ')
      : 'Requires expense.read'

  return (
    <>
      <PageHeader
        title="Firm Overview"
        description="Live workspace metrics for matters and intake. Financial totals and charts respect the currency filter below (no cross-currency mixing)."
      />

      {!hasPermission('dashboard.read') ? (
        <Alert variant="warning">You do not have permission to view the firm dashboard.</Alert>
      ) : (
        <div className="min-w-0 space-y-6">
          {data?.loadError ? (
            <Alert variant="warning">
              Some metrics could not be loaded (database migrations may be pending): {data.loadError}
            </Alert>
          ) : null}

          {canBilling || canCashbook || canExpense ? (
            <CurrencyFilter
              value={currencyFilter}
              currencies={data?.financialCurrencies ?? [defaultCurrency]}
              firmDefault={defaultCurrency}
              onChange={setCurrencyFilter}
            />
          ) : null}

          <div className="grid auto-rows-fr gap-4 grid-cols-1 min-[520px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 min-[1400px]:grid-cols-7">
            <KpiCard
              icon={Briefcase}
              label="Active matters"
              value={loading ? '—' : String(data?.activeMatters ?? 0)}
              href={hasPermission('matter.read') ? `/app/${firmId}/matters` : undefined}
              linkLabel="View register"
              accent="navy"
            />
            <KpiCard
              icon={Users}
              label="Contacts"
              value={loading ? '—' : String(data?.contacts ?? 0)}
              href={hasPermission('contact.read') ? `/app/${firmId}/contacts` : undefined}
              linkLabel="Open directory"
              accent="teal"
            />
            <KpiCard
              icon={UserPlus}
              label="Open inquiries"
              value={loading ? '—' : String(data?.openLeads ?? 0)}
              href={hasPermission('intake.read') ? `/app/${firmId}/intake` : undefined}
              linkLabel="Client intake"
              accent="gold"
            />
            <KpiCard
              icon={BadgeDollarSign}
              label="Outstanding"
              value={canBilling && data?.outstandingAmount != null ? outstandingLabel : '—'}
              href={canBilling ? `/app/${firmId}/billing` : undefined}
              linkLabel={canBilling ? 'Billing register' : undefined}
              hint={canBilling ? outstandingHint : 'Requires billing.read'}
              accent="gold"
            />
            <KpiCard
              icon={BadgeDollarSign}
              label="Billed (issued)"
              value={canBilling && data?.billingIssuedAmount != null ? billingIssuedLabel : '—'}
              href={canBilling ? `/app/${firmId}/billing` : undefined}
              linkLabel={canBilling ? 'Billing register' : undefined}
              hint={canBilling ? billingIssuedHint : 'Requires billing.read'}
              accent="navy"
            />
            <KpiCard
              icon={BadgeDollarSign}
              label="Paid"
              value={canBilling && data?.paidWithInvoiceAmount != null ? paidLabel : '—'}
              href={canBilling ? `/app/${firmId}/finance/overview` : undefined}
              linkLabel={canBilling ? 'Financial overview' : undefined}
              hint={canBilling ? paidHint : 'Requires billing.read'}
              accent="teal"
            />
            <KpiCard
              icon={Receipt}
              label="Expenses"
              value={expenseCardValue}
              href={
                canAccessExpenseApproval && hasPermission('expense.approve') && (data?.expenseInReviewCount ?? 0) > 0
                  ? `/app/${firmId}/expenses/approval`
                  : canExpense
                    ? `/app/${firmId}/expenses`
                    : undefined
              }
              linkLabel={
                canAccessExpenseApproval && hasPermission('expense.approve') && (data?.expenseInReviewCount ?? 0) > 0
                  ? 'Approve queue'
                  : canExpense
                    ? 'Expense register'
                    : undefined
              }
              hint={expenseCardHint}
              accent="gold"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <Card className="overflow-hidden transition-shadow duration-200 hover:shadow-(--shadow-elevated)">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-0">
                <div>
                  <CardTitle>Workspace activity</CardTitle>
                  <p className="mt-1 text-sm text-muted">New matters and inquiries — last 6 months (live data)</p>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <ChartFrame className="h-[280px] w-full">
                  {!hasActivity && !loading ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted">
                      <p>No activity yet.</p>
                      <Link to={`/app/${firmId}/matters`} className="text-slate-teal hover:underline">
                        Create your first matter
                      </Link>
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data?.activityByMonth ?? []} barGap={4} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e0db" vertical={false} />
                        <XAxis dataKey="month" tick={{ fill: '#6b7280', fontSize: 12 }} axisLine={false} tickLine={false} />
                        <YAxis allowDecimals={false} tick={{ fill: '#6b7280', fontSize: 12 }} axisLine={false} tickLine={false} />
                        <Tooltip
                          contentStyle={{
                            borderRadius: 8,
                            border: '1px solid #e2e0db',
                            boxShadow: '0 4px 12px rgba(23,43,58,0.08)',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: 12, paddingTop: 12 }} />
                        <Bar dataKey="matters" name="Matters" fill={CHART_COLORS.navy} radius={[4, 4, 0, 0]} maxBarSize={32} />
                        <Bar dataKey="inquiries" name="Inquiries" fill={CHART_COLORS.gold} radius={[4, 4, 0, 0]} maxBarSize={32} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </ChartFrame>
              </CardContent>
            </Card>

            <Card className="transition-shadow duration-200 hover:shadow-(--shadow-elevated)">
              <CardHeader className="space-y-0 pb-0">
                <CardTitle>Matter status</CardTitle>
                <p className="mt-1 text-sm text-muted">Current register breakdown</p>
              </CardHeader>
              <CardContent className="pt-2">
                <div className="h-[280px] w-full">
                  {!data?.mattersByStatus.length && !loading ? (
                    <div className="flex h-full items-center justify-center text-sm text-muted">No matters recorded.</div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data?.mattersByStatus ?? []}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={58}
                          outerRadius={88}
                          paddingAngle={3}
                          stroke="none"
                        >
                          {(data?.mattersByStatus ?? []).map((entry) => (
                            <Cell key={entry.key} fill={STATUS_COLORS[entry.key] ?? CHART_COLORS.teal} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            borderRadius: 8,
                            border: '1px solid #e2e0db',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 space-y-0 pb-0">
                <div>
                  <CardTitle>Operating cash</CardTitle>
                  <p className="mt-1 text-sm text-muted">Receipts vs disbursements from cashbook ({currency})</p>
                </div>
                {!canCashbook ? <Badge className="border-muted-gold/30 bg-muted-gold/10 font-normal">No access</Badge> : null}
              </CardHeader>
              <CardContent className="pt-4">
                <div className="relative h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data?.financialPreview ?? []} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <defs>
                        <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={CHART_COLORS.navy} stopOpacity={0.25} />
                          <stop offset="95%" stopColor={CHART_COLORS.navy} stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={CHART_COLORS.gold} stopOpacity={0.3} />
                          <stop offset="95%" stopColor={CHART_COLORS.gold} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e0db" vertical={false} />
                      <XAxis dataKey="month" tick={{ fill: '#6b7280', fontSize: 12 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: '#6b7280', fontSize: 12 }} axisLine={false} tickLine={false} />
                      <Tooltip formatter={(value) => formatMoney(Number(value), currency)} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        name="Revenue"
                        stroke={CHART_COLORS.navy}
                        fill="url(#revGrad)"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Area
                        type="monotone"
                        dataKey="expenses"
                        name="Expenses"
                        stroke={CHART_COLORS.gold}
                        fill="url(#expGrad)"
                        strokeWidth={2}
                        dot={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                  {!canCashbook ? (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-surface/55 backdrop-blur-[1px]">
                      <p className="rounded-lg border border-border bg-surface/90 px-4 py-2 text-center text-sm text-muted shadow-sm">
                        Requires cashbook.read permission
                      </p>
                    </div>
                  ) : !hasCashChart && !loading ? (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-surface/40">
                      <p className="text-sm text-muted">No posted cash yet — record payments or expenses.</p>
                    </div>
                  ) : null}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle>Quick actions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <ActionRow
                  icon={Briefcase}
                  title="Matter register"
                  detail="Create and open matters"
                  to={`/app/${firmId}/matters`}
                  show={hasPermission('matter.read')}
                />
                <ActionRow
                  icon={UserPlus}
                  title="Client intake"
                  detail="Inquiries and conflict review"
                  to={`/app/${firmId}/intake`}
                  show={hasPermission('intake.read')}
                />
                <ActionRow
                  icon={Timer}
                  title="Time entries"
                  detail="Record and review billable time"
                  to={`/app/${firmId}/time`}
                  show={canTime}
                />
                <ActionRow
                  icon={BadgeDollarSign}
                  title="Billing & collections"
                  detail="Draft invoices and record payments"
                  to={`/app/${firmId}/billing`}
                  show={canBilling}
                />
                <ActionRow
                  icon={Receipt}
                  title="Expenses"
                  detail="Receipts, approvals, and disbursements"
                  to={`/app/${firmId}/expenses`}
                  show={canExpense}
                />
                {!canTime && !canBilling ? (
                  <ActionRow icon={Clock} title="Time & billing" detail="Requires time or billing permissions" show={false} phase />
                ) : null}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </>
  )
}

function ChartFrame({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={className}>{children}</div>
}

function KpiCard({
  icon: Icon,
  label,
  value,
  href,
  linkLabel,
  hint,
  accent,
}: {
  icon: LucideIcon
  label: string
  value: string
  href?: string
  linkLabel?: string
  hint?: string
  accent: 'navy' | 'teal' | 'gold' | 'muted'
}) {
  const iconBg =
    accent === 'navy'
      ? 'bg-midnight-navy/10 text-midnight-navy'
      : accent === 'teal'
        ? 'bg-slate-teal/10 text-slate-teal'
        : accent === 'gold'
          ? 'bg-muted-gold/15 text-muted-gold'
          : 'bg-muted/10 text-muted'

  return (
    <Card className="h-full transition-all duration-200 hover:-translate-y-0.5 hover:shadow-(--shadow-elevated)">
      <CardContent className="flex h-full items-start gap-3 p-4 sm:gap-4 sm:p-6 sm:pt-6">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:h-12 sm:w-12 sm:rounded-2xl ${iconBg}`}
        >
          <Icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted sm:text-sm">{label}</p>
          <p className="mt-0.5 text-xl font-semibold tracking-tight text-midnight-navy tabular-nums sm:mt-1 sm:text-2xl 2xl:text-3xl">
            {value}
          </p>
          {hint ? <p className="mt-1.5 text-[11px] leading-snug text-muted break-words sm:text-xs">{hint}</p> : null}
          {href && linkLabel ? (
            <Link
              to={href}
              className="mt-2 inline-block text-xs font-medium text-slate-teal hover:underline sm:text-sm"
            >
              {linkLabel}
            </Link>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}

function ActionRow({
  icon: Icon,
  title,
  detail,
  to,
  show,
  phase,
}: {
  icon: LucideIcon
  title: string
  detail: string
  to?: string
  show: boolean
  phase?: boolean
}) {
  if (phase) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-border bg-warm-ivory/40 px-3 py-3 opacity-70">
        <Icon className="h-5 w-5 text-muted" />
        <div>
          <p className="text-sm font-medium text-midnight-navy">{title}</p>
          <p className="text-xs text-muted">{detail}</p>
        </div>
      </div>
    )
  }
  if (!show || !to) return null
  return (
    <Link
      to={to}
      className="flex items-center gap-3 rounded-xl border border-border bg-surface px-3 py-3 transition-colors hover:border-muted-gold/40 hover:bg-warm-ivory/50"
    >
      <Icon className="h-5 w-5 text-slate-teal" />
      <div>
        <p className="text-sm font-medium text-midnight-navy">{title}</p>
        <p className="text-xs text-muted">{detail}</p>
      </div>
    </Link>
  )
}