export type PlatformDashboardMetrics = {
  total_subscriptions: number
  total_sales_php: number
  near_due_count: number
  sales_by_month: { month: string; amount: number }[]
  subscriptions_by_type: { account_type: string; count: number }[]
  near_due_invoices: {
    id: string
    firm_id: string
    firm_name: string
    invoice_number: string
    amount_php: number
    due_date: string
    status: string
  }[]
}

export function parsePlatformDashboardMetrics(data: unknown): PlatformDashboardMetrics {
  const d = (data ?? {}) as Partial<PlatformDashboardMetrics>
  return {
    total_subscriptions: Number(d.total_subscriptions ?? 0),
    total_sales_php: Number(d.total_sales_php ?? 0),
    near_due_count: Number(d.near_due_count ?? 0),
    sales_by_month: (d.sales_by_month ?? []) as PlatformDashboardMetrics['sales_by_month'],
    subscriptions_by_type: (d.subscriptions_by_type ?? []) as PlatformDashboardMetrics['subscriptions_by_type'],
    near_due_invoices: (d.near_due_invoices ?? []) as PlatformDashboardMetrics['near_due_invoices'],
  }
}

export function formatMonthLabel(ym: string) {
  const [y, m] = ym.split('-').map(Number)
  if (!y || !m) return ym
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'short', year: '2-digit' })
}

export function formatPhp(amount: number) {
  return `₱${new Intl.NumberFormat('en-PH', { maximumFractionDigits: 0 }).format(amount)}`
}