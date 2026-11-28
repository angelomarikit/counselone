import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'

export function FinanceFiltersBar() {
  return (
    <div className="mb-6 flex flex-col gap-3 rounded-xl border border-border/80 bg-surface p-4 lg:flex-row lg:items-end">
      <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1 text-xs font-medium text-muted">
          Date from
          <Input type="date" defaultValue="2026-11-01" className="h-10" />
        </label>
        <label className="space-y-1 text-xs font-medium text-muted">
          Date to
          <Input type="date" defaultValue="2026-11-28" className="h-10" />
        </label>
        <label className="space-y-1 text-xs font-medium text-muted">
          Client
          <Select className="h-10" defaultValue="">
            <option value="">All clients</option>
            <option>Meridian Holdings</option>
            <option>Cebu Logistics Corp.</option>
          </Select>
        </label>
        <label className="space-y-1 text-xs font-medium text-muted">
          Matter
          <Select className="h-10" defaultValue="">
            <option value="">All matters</option>
            <option>M-2026-0042</option>
          </Select>
        </label>
      </div>
      <Button type="button" variant="ghost" className="shrink-0">
        Apply filters
      </Button>
    </div>
  )
}