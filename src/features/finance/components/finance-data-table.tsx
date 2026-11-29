import type { ReactNode } from 'react'
import { formatMoney } from '@/lib/money'
import { cn } from '@/lib/utils'

export type FinanceColumn<T> = {
  key: string
  header: string
  align?: 'left' | 'right'
  render?: (row: T) => ReactNode
}

export function FinanceDataTable<T extends { id: string }>({
  columns,
  rows,
  currency = 'PHP',
  emptyLabel = 'No records',
  onRowClick,
}: {
  columns: FinanceColumn<T>[]
  rows: readonly T[]
  currency?: string
  emptyLabel?: string
  onRowClick?: (row: T) => void
}) {
  if (!rows.length) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-warm-ivory/40 px-6 py-12 text-center text-sm text-muted">
        {emptyLabel}
      </div>
    )
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-surface">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-warm-ivory/60 text-left text-xs font-semibold uppercase tracking-wide text-muted">
            {columns.map((col) => (
              <th key={col.key} className={cn('px-4 py-3', col.align === 'right' && 'text-right')}>
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className={cn(
                'border-b border-border/60 last:border-0 hover:bg-warm-ivory/30',
                onRowClick && 'cursor-pointer',
              )}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {columns.map((col) => {
                const content = col.render ? col.render(row) : (row as Record<string, unknown>)[col.key]
                const isMoney = typeof content === 'number'
                return (
                  <td key={col.key} className={cn('px-4 py-3 text-midnight-navy', col.align === 'right' && 'text-right tabular-nums')}>
                    {isMoney ? formatMoney(content, currency) : (content as ReactNode)}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}