import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import { AppLoader } from '@/components/layout/app-loader'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { supabase } from '@/lib/supabase'
import { showQueryError } from '@/lib/query-ui'
import { formatUserError } from '@/lib/user-messages'
import { formatDateTime } from '@/lib/utils'
import {
  accountTypeLabel,
  billingStatusLabel,
  type PlatformFirmListRow,
} from '@/features/platform/platform-firm-types'

export function PlatformFirmsPage() {
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')

  const firmsQuery = useQuery({
    queryKey: ['platform-firms', debounced],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('platform_list_firms', {
        p_search: debounced.trim() || undefined,
        p_limit: 100,
        p_offset: 0,
      })
      if (error) throw error
      return (data ?? []) as PlatformFirmListRow[]
    },
  })

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(search), 300)
    return () => window.clearTimeout(id)
  }, [search])

  const rows = firmsQuery.data ?? []

  if (firmsQuery.isLoading) {
    return <AppLoader variant="content" label="Loading firms…" />
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-midnight-navy">Firm directory</h1>
          <p className="mt-1 text-sm text-muted">Search tenants, subscription profile, and seat usage.</p>
        </div>
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input
            className="h-11 pl-9"
            placeholder="Search name or slug…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {showQueryError(firmsQuery) ? (
        <Alert variant="error">{formatUserError(firmsQuery.error, 'Could not load firms. Try again in a moment.')}</Alert>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-border bg-warm-ivory/50 text-xs font-semibold tracking-wide text-muted uppercase">
              <tr>
                <th className="px-4 py-3">Firm</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Account</th>
                <th className="px-4 py-3">Seats</th>
                <th className="px-4 py-3">Billing</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {firmsQuery.isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-muted">
                    Loading firms…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-muted">
                    No firms match your search.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.firm_id} className="hover:bg-warm-ivory/40">
                    <td className="px-4 py-3">
                      <Link
                        to={`/platform/firms/${row.firm_id}`}
                        className="font-medium text-midnight-navy hover:text-slate-teal"
                      >
                        {row.name}
                      </Link>
                      <p className="font-mono text-xs text-muted">{row.slug}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge className="capitalize">{row.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-muted">{accountTypeLabel(row.account_type)}</td>
                    <td className="px-4 py-3 tabular-nums">
                      {row.active_member_count} / {row.seat_limit}
                    </td>
                    <td className="px-4 py-3 text-muted">{billingStatusLabel(row.billing_status)}</td>
                    <td className="px-4 py-3 text-muted whitespace-nowrap">{formatDateTime(row.created_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}