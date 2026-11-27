import { useMemo, useState } from 'react'
import { currencyOptionLabel, filterCurrencyOptions, normalizeCurrencyCode, sortedCurrencyOptions } from '@/lib/currencies'
import { cn } from '@/lib/utils'

export function CurrencySelect({
  id,
  value,
  onChange,
  disabled,
  className,
  showSearch = true,
}: {
  id?: string
  value: string
  onChange: (code: string) => void
  disabled?: boolean
  className?: string
  showSearch?: boolean
}) {
  const [search, setSearch] = useState('')
  const options = useMemo(() => (showSearch && search ? filterCurrencyOptions(search) : sortedCurrencyOptions()), [search, showSearch])

  return (
    <div className={cn('space-y-2', className)}>
      {showSearch ? (
        <input
          type="search"
          className="h-9 w-full rounded-md border border-border bg-surface px-3 text-sm"
          placeholder="Search currency code…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          disabled={disabled}
          aria-label="Search currencies"
        />
      ) : null}
      <select
        id={id}
        className="h-11 w-full rounded-md border border-border bg-surface px-3 text-sm"
        value={normalizeCurrencyCode(value)}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((code) => (
          <option key={code} value={code}>
            {currencyOptionLabel(code)}
          </option>
        ))}
      </select>
    </div>
  )
}