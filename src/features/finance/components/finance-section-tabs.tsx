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
    <div className="-mx-1 mb-6 flex gap-1.5 overflow-x-auto overscroll-x-contain border-b border-border pb-3 sm:mx-0 sm:flex-wrap sm:gap-2">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={cn(
            'shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 sm:py-2 sm:text-sm',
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