import { normalizeCurrencyCode } from '@/lib/currencies'
import { cn } from '@/lib/utils'

export function CurrencyFilter({
  value,
  currencies,
  firmDefault,
  onChange,
  className,
}: {
  value: string
  currencies: string[]
  firmDefault: string
  onChange: (code: string) => void
  className?: string
}) {
  const options = [...new Set([normalizeCurrencyCode(firmDefault), ...currencies.map((c) => normalizeCurrencyCode(c))])].sort()

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <span className="text-xs font-semibold uppercase tracking-wide text-muted">Currency</span>
      <select
        className="h-9 rounded-md border border-border bg-surface px-3 text-sm font-medium text-midnight-navy"
        value={normalizeCurrencyCode(value)}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((code) => (
          <option key={code} value={code}>
            {code}
            {code === normalizeCurrencyCode(firmDefault) ? ' (firm default)' : ''}
          </option>
        ))}
      </select>
    </div>
  )
}