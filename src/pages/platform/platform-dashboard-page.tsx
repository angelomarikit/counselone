import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { AlertTriangle, Banknote, Building2, CreditCard, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AppLoader } from '@/components/layout/app-loader'
import { Alert } from '@/components/ui/alert'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  formatMonthLabel,
  formatPhp,
  parsePlatformDashboardMetrics,
} from '@/features/platform/platform-billing-types'
import type { PlatformFirmListRow } from '@/features/platform/platform-firm-types'
import { supabase } from '@/lib/supabase'
import { anyQueryError, anyQueryLoading } from '@/lib/query-ui'
import { formatUserError } from '@/lib/user-messages'

const CHART = { navy: '#172B3A', gold: '#B89A62', teal: '#344B50' }

export function PlatformDashboardPage() {
  const metricsQuery = useQuery({
    queryKey: ['platform-dashboard-metrics'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('platform_dashboard_metrics')
      if (error) throw error
      return parsePlatformDashboardMetrics(data)
    },
  })

  const firmsQuery = useQuery({
    queryKey: ['platform-firms', 'summary'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('platform_list_firms', { p_limit: 100, p_offset: 0 })
      if (error) throw error
      return (data ?? []) as PlatformFirmListRow[]
    },
  })

  const metrics = metricsQuery.data
  const rows = firmsQuery.data ?? []
  const activeFirms = rows.filter((r) => r.status === 'active').length
  const totalMembers = rows.reduce((sum, r) => sum + Number(r.active_member_count), 0)

  const salesChart = useMemo(
    () =>
      (metrics?.sales_by_month ?? []).map((r) => ({
        month: formatMonthLabel(r.month),
        sales: Number(r.amount),
      })),
    [metrics?.sales_by_month],
  )

  const subChart = useMemo(
    () =>
      (metrics?.subscriptions_by_type ?? []).map((r) => ({
        type: r.account_type,
        count: Number(r.count),
      })),
    [metrics?.subscriptions_by_type],
  )

  const loading = anyQueryLoading(metricsQuery, firmsQuery)
  const loadError = anyQueryError(metricsQuery, firmsQuery)

  if (loading) {
    return <AppLoader variant="content" label="Loading dashboard…" />
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8">
      {loadError ? (
        <Alert variant="error">
          {formatUserError(loadError, 'Could not load the dashboard. Try again in a moment.')}
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard icon={CreditCard} label="Subscriptions (billable)" value={metricsQuery.isLoading ? '—' : String(metrics?.total_subscriptions ?? 0)} hint="Non-partner, active billing" />
        <KpiCard icon={Banknote} label="Total sales" value={metricsQuery.isLoading ? '—' : formatPhp(metrics?.total_sales_php ?? 0)} hint="Paid platform invoices" />
        <KpiCard icon={AlertTriangle} label="Near due" value={metricsQuery.isLoading ? '—' : String(metrics?.near_due_count ?? 0)} hint="Due within 14 days" />
        <KpiCard icon={Building2} label="Firms" value={firmsQuery.isLoading ? '—' : String(rows.length)} hint={`${activeFirms} active · ${totalMembers} members`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Sales (line)</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            {salesChart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={salesChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e8e4dc" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => formatPhp(Number(v ?? 0))} />
                  <Line type="monotone" dataKey="sales" stroke={CHART.navy} strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-sm text-muted">Sales appear here after invoices are marked paid.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Subscriptions by plan</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            {subChart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={subChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e8e4dc" />
                  <XAxis dataKey="type" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill={CHART.gold} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-sm text-muted">No subscription profiles yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between border-b border-border">
          <CardTitle className="text-lg">Invoices nearing due date</CardTitle>
          <Link to="/platform/finance/invoices" className="text-sm text-slate-teal hover:underline">
            All invoices
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          {(metrics?.near_due_invoices ?? []).length === 0 ? (
            <p className="p-6 text-sm text-muted">No sent invoices due in the next 14 days.</p>
          ) : (
            <ul className="divide-y divide-border">
              {(metrics?.near_due_invoices ?? []).map((inv) => (
                <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 text-sm">
                  <span className="font-mono text-xs">{inv.invoice_number}</span>
                  <span>{inv.firm_name}</span>
                  <span>{formatPhp(Number(inv.amount_php))}</span>
                  <span className="text-muted">Due {inv.due_date}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-border">
          <CardTitle className="text-lg">Quick actions</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3 p-6">
          <ActionLink to="/platform/provision" primary>
            <Plus className="h-4 w-4" />
            Provision firm
          </ActionLink>
          <ActionLink to="/platform/finance/subscription-billing">Subscription billing</ActionLink>
          <ActionLink to="/platform/finance/invoices">Invoices</ActionLink>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between border-b border-border">
          <CardTitle className="text-lg">Recently provisioned</CardTitle>
          <Link to="/platform/firms" className="text-sm font-medium text-slate-teal hover:underline">
            See all
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          {firmsQuery.isLoading ? (
            <p className="p-6 text-sm text-muted">Loading firms…</p>
          ) : rows.length === 0 ? (
            <p className="p-6 text-sm text-muted">No firms yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {rows.slice(0, 6).map((row) => (
                <li key={row.firm_id}>
                  <Link
                    to={`/platform/firms/${row.firm_id}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 text-sm hover:bg-warm-ivory/60"
                  >
                    <span className="font-medium text-midnight-navy">{row.name}</span>
                    <span className="text-muted">
                      {row.active_member_count} members · {row.account_type}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function KpiCard({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Building2
  label: string
  value: string
  hint: string
}) {
  return (
    <Card className="border-border/80">
      <CardContent className="flex gap-4 p-5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-midnight-navy/5 text-midnight-navy">
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <p className="text-xs font-medium tracking-wide text-muted uppercase">{label}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-midnight-navy">{value}</p>
          <p className="mt-0.5 text-xs text-muted">{hint}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function ActionLink({
  to,
  children,
  primary,
}: {
  to: string
  children: React.ReactNode
  primary?: boolean
}) {
  return (
    <Link
      to={to}
      className={
        primary
          ? 'inline-flex h-11 items-center gap-2 rounded-lg bg-midnight-navy px-5 text-sm font-medium text-white hover:bg-[#1f3a4d]'
          : 'inline-flex h-11 items-center rounded-lg border border-border bg-surface px-5 text-sm font-medium text-midnight-navy hover:bg-warm-ivory'
      }
    >
      {children}
    </Link>
  )
}