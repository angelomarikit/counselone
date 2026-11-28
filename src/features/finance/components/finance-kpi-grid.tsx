import { formatMoney } from '@/lib/money'

type Kpi = { id: string; label: string; value: number; trend?: string }

export function FinanceKpiGrid({ items, currency = 'PHP' }: { items: readonly Kpi[]; currency?: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((kpi) => (
        <div
          key={kpi.id}
          className="rounded-xl border border-border/80 bg-surface p-5 shadow-sm transition-shadow hover:shadow-md"
        >
          <p className="text-xs font-medium uppercase tracking-wide text-muted">{kpi.label}</p>
          <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-midnight-navy">
            {formatMoney(kpi.value, currency)}
          </p>
          {kpi.trend ? <p className="mt-1 text-xs text-slate-teal">{kpi.trend} vs prior period</p> : null}
        </div>
      ))}
    </div>
  )
}