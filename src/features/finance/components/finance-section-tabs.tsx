import { cn } from '@/lib/utils'

export type FinanceTab = { id: string; label: string }

export function FinanceSectionTabs({
  tabs,
  active,
  onChange,
}: {
  tabs: FinanceTab[]
  active: string
  onChange: (id: string) => void
}) {
  return (
    <div className="mb-6 flex flex-wrap gap-2 border-b border-border pb-3">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={cn(
            'rounded-lg px-3 py-2 text-sm font-medium transition-colors',
            active === tab.id
              ? 'bg-midnight-navy text-white'
              : 'text-slate-teal hover:bg-warm-ivory hover:text-midnight-navy',
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}