import { useMemo, useState } from 'react'
import { filterMattersBySearch, formatMatterLabel, type MatterOption } from '@/lib/matter-label'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { cn } from '@/lib/utils'

export function MatterSelect({
  matters,
  value,
  onChange,
  disabled,
  className,
  selectClassName,
  placeholder = 'Select matter…',
  searchPlaceholder = 'Search by matter number, title, or client…',
  showSearch = true,
  id,
}: {
  matters: MatterOption[]
  value: string
  onChange: (matterId: string) => void
  disabled?: boolean
  className?: string
  selectClassName?: string
  placeholder?: string
  searchPlaceholder?: string
  showSearch?: boolean
  id?: string
}) {
  const [filter, setFilter] = useState('')

  const options = useMemo(() => {
    let list = filterMattersBySearch(matters, filter)
    if (value && !list.some((m) => m.id === value)) {
      const selected = matters.find((m) => m.id === value)
      if (selected) list = [selected, ...list]
    }
    return list
  }, [matters, filter, value])

  return (
    <div className={cn('space-y-2', className)}>
      {showSearch && !disabled ? (
        <Input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
        />
      ) : null}
      <Select
        id={id}
        value={value}
        disabled={disabled}
        className={selectClassName}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{placeholder}</option>
        {options.map((m) => (
          <option key={m.id} value={m.id}>
            {formatMatterLabel(m)}
          </option>
        ))}
      </Select>
    </div>
  )
}