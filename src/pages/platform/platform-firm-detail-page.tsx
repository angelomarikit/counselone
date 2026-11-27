import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Mail, Users } from 'lucide-react'
import { AppLoader } from '@/components/layout/app-loader'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { PlatformFirmSubscriptionEditor } from '@/features/platform/platform-firm-subscription-editor'
import {
  accountTypeLabel,
  billingStatusLabel,
  parsePlatformFirmDetail,
} from '@/features/platform/platform-firm-types'
import { supabase } from '@/lib/supabase'
import { showQueryError } from '@/lib/query-ui'
import { cn, formatDateTime } from '@/lib/utils'

type TabId = 'overview' | 'members' | 'subscription' | 'invitations'

type MemberRow = {
  id: string
  status: string
  joined_at: string | null
  profile?: { email: string; full_name: string | null }
  roles: string[]
}

export function PlatformFirmDetailPage() {
  const { firmId } = useParams<{ firmId: string }>()
  const [tab, setTab] = useState<TabId>('overview')

  const detailQuery = useQuery({
    queryKey: ['platform-firm', firmId],
    enabled: Boolean(firmId),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('platform_get_firm', { p_firm_id: firmId! })
      if (error) throw error
      return parsePlatformFirmDetail(data)
    },
  })

  const membersQuery = useQuery({
    queryKey: ['platform-firm-members', firmId],
    enabled: Boolean(firmId) && tab === 'members',
    queryFn: async () => {
      const { data: memberships, error: membershipError } = await supabase
        .from('firm_memberships')
        .select('id, user_id, status, joined_at')
        .eq('firm_id', firmId!)
      if (membershipError) throw membershipError

      const userIds = (memberships ?? []).map((m) => m.user_id)
      const profileMap = new Map<string, MemberRow['profile']>()
      if (userIds.length) {
        const { data: profiles, error: profileError } = await supabase
          .from('profiles')
          .select('id, email, full_name')
          .in('id', userIds)
        if (profileError) throw profileError
        for (const p of profiles ?? []) profileMap.set(p.id, p)
      }

      const membershipIds = (memberships ?? []).map((m) => m.id)
      const rolesByMembership = new Map<string, string[]>()
      if (membershipIds.length) {
        const { data: mrs, error: mrErr } = await supabase
          .from('membership_roles')
          .select('membership_id, role_id')
          .in('membership_id', membershipIds)
        if (mrErr) throw mrErr
        const { data: roleRows, error: rolesErr } = await supabase.from('roles').select('id, code')
        if (rolesErr) throw rolesErr
        const roleMap = new Map((roleRows ?? []).map((r) => [r.id, r.code]))
        for (const mr of mrs ?? []) {
          const code = roleMap.get(mr.role_id)
          if (!code) continue
          const list = rolesByMembership.get(mr.membership_id) ?? []
          list.push(code)
          rolesByMembership.set(mr.membership_id, list)
        }
      }

      return (memberships ?? []).map((m) => ({
        id: m.id,
        status: m.status,
        joined_at: m.joined_at,
        profile: profileMap.get(m.user_id),
        roles: rolesByMembership.get(m.id) ?? [],
      })) as MemberRow[]
    },
  })

  const invitationsQuery = useQuery({
    queryKey: ['platform-firm-invites', firmId],
    enabled: Boolean(firmId) && tab === 'invitations',
    queryFn: async () => {
      const { data, error } = await supabase
        .from('firm_invitations')
        .select('id, email, status, role_id, created_at, expires_at')
        .eq('firm_id', firmId!)
        .order('created_at', { ascending: false })
      if (error) throw error
      const rows = data ?? []
      const roleIds = [...new Set(rows.map((r) => r.role_id))]
      const roleMap = new Map<string, string>()
      if (roleIds.length) {
        const { data: roles, error: rolesErr } = await supabase.from('roles').select('id, code').in('id', roleIds)
        if (rolesErr) throw rolesErr
        for (const role of roles ?? []) roleMap.set(role.id, role.code)
      }
      return rows.map((row) => ({
        id: row.id,
        email: row.email,
        status: row.status,
        role_code: roleMap.get(row.role_id) ?? '—',
        created_at: row.created_at,
        expires_at: row.expires_at,
      }))
    },
  })

  if (!firmId) return null

  const detail = detailQuery.data

  if (detailQuery.isLoading || detailQuery.isFetching) {
    return <AppLoader variant="content" label="Loading firm…" />
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <Link to="/platform/firms" className="inline-flex items-center gap-2 text-sm text-slate-teal hover:underline">
        <ArrowLeft className="h-4 w-4" />
        Back to firms
      </Link>

      {showQueryError(detailQuery) ? (
        <Alert variant="error">{(detailQuery.error as Error).message}</Alert>
      ) : null}

      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-midnight-navy">{detail?.firm.name ?? 'Firm'}</h1>
        {detail ? (
          <p className="font-mono text-sm text-muted">
            {detail.firm.slug} · {detail.firm.status}
          </p>
        ) : null}
      </header>

      <nav className="flex flex-wrap gap-2 border-b border-border pb-2">
        {(
          [
            ['overview', 'Overview'],
            ['members', 'Members'],
            ['subscription', 'Subscription'],
            ['invitations', 'Invitations'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              'rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              tab === id
                ? 'bg-midnight-navy text-white'
                : 'text-midnight-navy hover:bg-warm-ivory',
            )}
          >
            {label}
          </button>
        ))}
      </nav>

      {!detail ? null : tab === 'overview' ? (
        <Card>
          <CardContent className="grid gap-4 p-6 sm:grid-cols-2">
            <Info label="Legal name" value={detail.firm.legal_name ?? '—'} />
            <Info label="Currency" value={detail.firm.default_currency} />
            <Info label="Timezone" value={detail.firm.timezone} />
            <Info label="Created" value={formatDateTime(detail.firm.created_at)} />
            <Info label="Account type" value={accountTypeLabel(detail.subscription.account_type)} />
            <Info
              label="Seats"
              value={`${detail.counts.active_members} active / ${detail.subscription.seat_limit} licensed`}
            />
            <Info label="Billing" value={billingStatusLabel(detail.subscription.billing_status)} />
            <Info label="Monthly (PHP)" value={String(detail.subscription.monthly_amount_php)} />
          </CardContent>
        </Card>
      ) : tab === 'members' ? (
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-sm text-muted">
            <Users className="h-4 w-4" />
            Membership metadata only — no matter access from platform.
          </div>
          {showQueryError(membersQuery) ? (
            <Alert variant="error">{(membersQuery.error as Error).message}</Alert>
          ) : null}
          <div className="overflow-hidden rounded-xl border border-border bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-warm-ivory/50 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Roles</th>
                  <th className="px-4 py-3">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {membersQuery.isLoading ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-muted">
                      Loading members…
                    </td>
                  </tr>
                ) : (membersQuery.data ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-muted">
                      No memberships.
                    </td>
                  </tr>
                ) : (
                  (membersQuery.data ?? []).map((row) => (
                    <tr key={row.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium">{row.profile?.full_name ?? '—'}</p>
                        <p className="text-xs text-muted">{row.profile?.email ?? '—'}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge className="capitalize">{row.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-muted">{row.roles.join(', ') || '—'}</td>
                      <td className="px-4 py-3 text-muted">
                        {row.joined_at ? formatDateTime(row.joined_at) : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'subscription' ? (
        <PlatformFirmSubscriptionEditor firmId={firmId} detail={detail} />
      ) : (
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-sm text-muted">
            <Mail className="h-4 w-4" />
            Pending and historical invitations for this firm.
          </div>
          {showQueryError(invitationsQuery) ? (
            <Alert variant="error">{(invitationsQuery.error as Error).message}</Alert>
          ) : null}
          <div className="overflow-hidden rounded-xl border border-border bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-warm-ivory/50 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3">Expires</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {invitationsQuery.isLoading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-muted">
                      Loading invitations…
                    </td>
                  </tr>
                ) : (invitationsQuery.data ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-muted">
                      No invitations.
                    </td>
                  </tr>
                ) : (
                  (invitationsQuery.data ?? []).map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-4 py-3">{inv.email}</td>
                      <td className="px-4 py-3 text-muted">{inv.role_code}</td>
                      <td className="px-4 py-3">
                        <Badge className="capitalize">{inv.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-muted">{formatDateTime(inv.created_at)}</td>
                      <td className="px-4 py-3 text-muted">
                        {inv.expires_at ? formatDateTime(inv.expires_at) : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium tracking-wide text-muted uppercase">{label}</p>
      <p className="mt-1 text-sm font-medium text-midnight-navy">{value}</p>
    </div>
  )
}