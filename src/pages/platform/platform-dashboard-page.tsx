import { useQuery } from '@tanstack/react-query'
import { Building2, Plus, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Alert } from '@/components/ui/alert'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { supabase } from '@/lib/supabase'
import { formatUserError } from '@/lib/user-messages'
import type { PlatformFirmListRow } from '@/features/platform/platform-firm-types'

export function PlatformDashboardPage() {
  const firmsQuery = useQuery({
    queryKey: ['platform-firms', 'summary'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('platform_list_firms', {
        p_limit: 100,
        p_offset: 0,
      })
      if (error) throw error
      return (data ?? []) as PlatformFirmListRow[]
    },
  })

  const rows = firmsQuery.data ?? []
  const activeFirms = rows.filter((r) => r.status === 'active').length
  const partnerFirms = rows.filter((r) => r.account_type === 'partner').length
  const totalMembers = rows.reduce((sum, r) => sum + Number(r.active_member_count), 0)

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8">
      {firmsQuery.error ? (
        <Alert variant="error">{formatUserError(firmsQuery.error, 'Could not load the firm directory. Try again in a moment.')}</Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          icon={Building2}
          label="Firms"
          value={firmsQuery.isLoading ? '—' : String(rows.length)}
          hint={`${activeFirms} active`}
        />
        <KpiCard
          icon={Users}
          label="Active members"
          value={firmsQuery.isLoading ? '—' : String(totalMembers)}
          hint="Across all tenants"
        />
        <KpiCard
          icon={Building2}
          label="Partner accounts"
          value={firmsQuery.isLoading ? '—' : String(partnerFirms)}
          hint="Billing exempt"
        />
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-border">
          <CardTitle className="text-lg">Quick actions</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3 p-6">
          <Link
            to="/platform/provision"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-midnight-navy bg-midnight-navy px-5 text-sm font-medium text-white hover:bg-[#1f3a4d]"
          >
            <Plus className="h-4 w-4" />
            Provision firm
          </Link>
          <Link
            to="/platform/firms"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-teal bg-slate-teal px-5 text-sm font-medium text-white hover:bg-[#3f5c62]"
          >
            View firm directory
          </Link>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between border-b border-border">
          <CardTitle className="text-lg">Recently provisioned</CardTitle>
          <Link to="/platform/firms" className="text-sm font-medium text-slate-teal hover:underline">
            See all
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          {firmsQuery.isLoading ? (
            <p className="p-6 text-sm text-muted">Loading firms…</p>
          ) : rows.length === 0 ? (
            <p className="p-6 text-sm text-muted">No firms yet. Use Provision to create the first workspace.</p>
          ) : (
            <ul className="divide-y divide-border">
              {rows.slice(0, 8).map((row) => (
                <li key={row.firm_id}>
                  <Link
                    to={`/platform/firms/${row.firm_id}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 text-sm hover:bg-warm-ivory/60"
                  >
                    <span className="font-medium text-midnight-navy">{row.name}</span>
                    <span className="text-muted">
                      {row.active_member_count} members · {row.account_type}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function KpiCard({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Building2
  label: string
  value: string
  hint: string
}) {
  return (
    <Card className="border-border/80">
      <CardContent className="flex gap-4 p-5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-midnight-navy/5 text-midnight-navy">
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <p className="text-xs font-medium tracking-wide text-muted uppercase">{label}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-midnight-navy">{value}</p>
          <p className="mt-0.5 text-xs text-muted">{hint}</p>
        </div>
      </CardContent>
    </Card>
  )
}