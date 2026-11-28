import { BarChart3, Bell, Search } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Sanitized demonstration dashboard — not live customer data. */
export function ProductPreviewMock({ fullWidth = false }: { fullWidth?: boolean }) {
  return (
    <div
      className={cn(
        'relative overflow-hidden bg-surface',
        fullWidth
          ? 'border-t border-midnight-navy/10'
          : 'rounded-2xl border border-midnight-navy/10 shadow-(--shadow-elevated)',
      )}
    >
      <p className="absolute right-3 top-3 z-10 rounded-full bg-midnight-navy/90 px-2.5 py-1 text-[10px] font-medium tracking-wide text-warm-ivory uppercase">
        Demo data
      </p>
      <div
        className={cn(
          'flex text-[11px]',
          fullWidth ? 'min-h-[280px] sm:min-h-[320px]' : 'min-h-[420px] sm:min-h-[480px]',
        )}
      >
        <aside className="hidden w-36 shrink-0 flex-col gap-1 bg-midnight-navy p-3 text-warm-ivory sm:flex lg:w-40">
          <p className="mb-2 font-display text-sm font-semibold">
            Counsel<span className="text-muted-gold">One</span>
          </p>
          {['Overview', 'Matters', 'Calendar', 'Billing', 'Documents'].map((item, i) => (
            <span
              key={item}
              className={
                i === 0
                  ? 'rounded-md bg-muted-gold/25 px-2 py-1.5 font-medium text-warm-ivory'
                  : 'rounded-md px-2 py-1.5 text-warm-ivory/75'
              }
            >
              {item}
            </span>
          ))}
        </aside>
        <div className="min-w-0 flex-1 bg-warm-ivory">
          <div className="flex items-center gap-2 border-b border-border/80 bg-slate-teal/10 px-3 py-2">
            <div className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-full border border-border/80 bg-surface px-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-slate-teal" aria-hidden />
              <span className="truncate text-muted">Search matters, contacts, documents…</span>
            </div>
            <Bell className="h-4 w-4 text-muted" aria-hidden />
          </div>
          <div className="space-y-3 p-3 sm:p-4">
            <p className="text-sm font-semibold text-midnight-navy">Firm overview</p>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              {[
                { label: 'Active matters', value: '24' },
                { label: 'Billable hours', value: '186.5' },
                { label: 'Outstanding', value: '₱124k' },
                { label: 'Upcoming', value: '7' },
              ].map((m) => (
                <div key={m.label} className="rounded-lg border border-border/80 bg-surface p-2.5 shadow-sm">
                  <p className="text-[10px] text-muted">{m.label}</p>
                  <p className="mt-0.5 text-base font-semibold text-midnight-navy">{m.value}</p>
                </div>
              ))}
            </div>
            <div className="grid gap-2 md:grid-cols-2">
              <div className="rounded-lg border border-border/80 bg-surface p-3">
                <p className="mb-2 flex items-center gap-1 text-xs font-medium text-midnight-navy">
                  <BarChart3 className="h-3.5 w-3.5" aria-hidden /> Billing trend
                </p>
                <div className="flex h-24 items-end gap-1">
                  {[40, 55, 48, 62, 58, 72].map((h, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-sm bg-slate-teal/80"
                      style={{ height: `${h}%` }}
                      aria-hidden
                    />
                  ))}
                </div>
              </div>
              <div className="rounded-lg border border-border/80 bg-surface p-3">
                <p className="mb-2 text-xs font-medium text-midnight-navy">Matter status</p>
                <div className="flex flex-wrap gap-2">
                  {[
                    ['Active', '62%'],
                    ['On hold', '18%'],
                    ['Draft', '20%'],
                  ].map(([k, v]) => (
                    <span key={k} className="rounded-full bg-warm-ivory px-2 py-1 text-[10px] text-slate-teal">
                      {k} {v}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}