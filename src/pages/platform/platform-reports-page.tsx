import { useQuery } from '@tanstack/react-query'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { AppLoader } from '@/components/layout/app-loader'
import { Alert } from '@/components/ui/alert'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  formatMonthLabel,
  formatPhp,
  parsePlatformDashboardMetrics,
} from '@/features/platform/platform-billing-types'
import { supabase } from '@/lib/supabase'
import { showQueryError } from '@/lib/query-ui'
import { formatUserError } from '@/lib/user-messages'

const CHART = { navy: '#172B3A', gold: '#B89A62', teal: '#344B50' }

export function PlatformReportsPage({ embedded = false }: { embedded?: boolean }) {
  const reportQuery = useQuery({
    queryKey: ['platform-reports'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('platform_reports_summary')
      if (error) throw error
      return data as {
        metrics?: unknown
        invoices_by_status?: { status: string; count: number; total_php: number }[]
        generated_at?: string
      }
    },
  })

  if (reportQuery.isLoading || reportQuery.isFetching) {
    return <AppLoader variant="content" label="Loading reports…" />
  }

  const metrics = parsePlatformDashboardMetrics(reportQuery.data?.metrics)
  const salesChart = metrics.sales_by_month.map((r) => ({
    month: formatMonthLabel(r.month),
    sales: Number(r.amount),
  }))
  const statusRows = reportQuery.data?.invoices_by_status ?? []

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      {!embedded ? (
        <div>
          <h1 className="text-2xl font-semibold text-midnight-navy">Reports</h1>
          <p className="text-sm text-muted">Platform revenue and subscription billing summary.</p>
        </div>
      ) : null}

      {showQueryError(reportQuery) ? (
        <Alert variant="error">{formatUserError(reportQuery.error)}</Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Billable subscriptions" value={String(metrics.total_subscriptions)} />
        <Stat label="Total sales (paid)" value={formatPhp(metrics.total_sales_php)} />
        <Stat label="Near due (14d)" value={String(metrics.near_due_count)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Sales trend (paid invoices)</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            {salesChart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={salesChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e8e4dc" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => formatPhp(Number(v ?? 0))} />
                  <Line type="monotone" dataKey="sales" stroke={CHART.navy} strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-sm text-muted">No paid invoices in the last six months.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Invoices by status</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            {statusRows.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusRows.map((r) => ({ name: r.status, count: r.count }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e8e4dc" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="count" fill={CHART.teal} name="Count" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-sm text-muted">No invoice data yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Invoice totals by status</CardTitle>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-muted">
                <th className="pb-2">Status</th>
                <th className="pb-2">Count</th>
                <th className="pb-2">Amount (PHP)</th>
              </tr>
            </thead>
            <tbody>
              {statusRows.map((r) => (
                <tr key={r.status} className="border-t border-border">
                  <td className="py-2 capitalize">{r.status}</td>
                  <td className="py-2">{r.count}</td>
                  <td className="py-2">{formatPhp(Number(r.total_php ?? 0))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
        <p className="mt-1 text-2xl font-semibold text-midnight-navy">{value}</p>
      </CardContent>
    </Card>
  )
}