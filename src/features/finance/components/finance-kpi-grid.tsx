import { formatMoney } from '@/lib/money'

type Kpi = { id: string; label: string; value: number; trend?: string }

export function FinanceKpiGrid({ items, currency = 'PHP' }: { items: readonly Kpi[]; currency?: string }) {
  return (
    <div className="grid auto-rows-fr gap-4 grid-cols-1 min-[520px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {items.map((kpi) => (
        <div
          key={kpi.id}
          className="min-w-0 rounded-xl border border-border/80 bg-surface p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5"
        >
          <p className="text-xs font-medium uppercase tracking-wide text-muted break-words">{kpi.label}</p>
          <p className="mt-2 font-display text-xl font-semibold tabular-nums text-midnight-navy sm:text-2xl">
            {formatMoney(kpi.value, currency)}
          </p>
          {kpi.trend ? (
            <p className="mt-1 text-xs leading-snug text-slate-teal break-words">{kpi.trend} vs prior period</p>
          ) : null}
        </div>
      ))}
    </div>
  )
}