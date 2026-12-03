import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { supabase } from '@/lib/supabase'

export type FinanceFiltersValue = {
  dateFrom: string
  dateTo: string
  clientName: string
  matterRef: string
}

export const EMPTY_FINANCE_FILTERS: FinanceFiltersValue = {
  dateFrom: '',
  dateTo: '',
  clientName: '',
  matterRef: '',
}

export function FinanceFiltersBar({
  value,
  onApply,
}: {
  value?: FinanceFiltersValue
  onApply?: (filters: FinanceFiltersValue) => void
}) {
  const { firmId } = useParams<{ firmId: string }>()
  const [draft, setDraft] = useState<FinanceFiltersValue>(value ?? EMPTY_FINANCE_FILTERS)

  const clientsQuery = useQuery({
    queryKey: ['finance-filter-clients', firmId],
    enabled: Boolean(firmId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contacts')
        .select('id, display_name')
        .eq('firm_id', firmId!)
        .is('archived_at', null)
        .order('display_name')
      if (error) throw error
      return data ?? []
    },
  })

  const mattersQuery = useQuery({
    queryKey: ['finance-filter-matters', firmId],
    enabled: Boolean(firmId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('matters')
        .select('id, reference_number, title')
        .eq('firm_id', firmId!)
        .order('created_at', { ascending: false })
        .limit(200)
      if (error) throw error
      return data ?? []
    },
  })

  const hasAnyFilter = Boolean(draft.dateFrom || draft.dateTo || draft.clientName || draft.matterRef)

  return (
    <div className="mb-6 flex flex-col gap-3 rounded-xl border border-border/80 bg-surface p-4 lg:flex-row lg:items-end">
      <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1 text-xs font-medium text-muted">
          Date from
          <Input
            type="date"
            value={draft.dateFrom}
            onChange={(e) => setDraft((s) => ({ ...s, dateFrom: e.target.value }))}
            className="h-10"
          />
        </label>
        <label className="space-y-1 text-xs font-medium text-muted">
          Date to
          <Input
            type="date"
            value={draft.dateTo}
            onChange={(e) => setDraft((s) => ({ ...s, dateTo: e.target.value }))}
            className="h-10"
          />
        </label>
        <label className="space-y-1 text-xs font-medium text-muted">
          Client
          <Select
            className="h-10"
            value={draft.clientName}
            onChange={(e) => setDraft((s) => ({ ...s, clientName: e.target.value }))}
          >
            <option value="">All clients</option>
            {(clientsQuery.data ?? []).map((c) => (
              <option key={c.id} value={c.display_name}>
                {c.display_name}
              </option>
            ))}
          </Select>
        </label>
        <label className="space-y-1 text-xs font-medium text-muted">
          Matter
          <Select
            className="h-10"
            value={draft.matterRef}
            onChange={(e) => setDraft((s) => ({ ...s, matterRef: e.target.value }))}
          >
            <option value="">All matters</option>
            {(mattersQuery.data ?? []).map((m) => (
              <option key={m.id} value={m.reference_number}>
                {m.reference_number} — {m.title}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button type="button" variant="ghost" onClick={() => onApply?.(draft)}>
          Apply filters
        </Button>
        {hasAnyFilter ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setDraft(EMPTY_FINANCE_FILTERS)
              onApply?.(EMPTY_FINANCE_FILTERS)
            }}
          >
            Clear
          </Button>
        ) : null}
      </div>
    </div>
  )
}
