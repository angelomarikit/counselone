import { cn } from '@/lib/utils'

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
  className?: string
}) {
  return (
    <div
      className={cn(
        'inline-flex rounded-lg border border-border/80 bg-warm-ivory/80 p-1 shadow-sm',
        className,
      )}
      role="tablist"
    >
      {options.map((opt) => {
        const active = value === opt.value
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            className={cn(
              'rounded-md px-3 py-1.5 text-xs font-medium transition-all',
              active
                ? 'bg-midnight-navy text-white shadow-sm'
                : 'text-muted hover:bg-surface/80 hover:text-midnight-navy',
            )}
            onClick={() => onChange(opt.value)}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}