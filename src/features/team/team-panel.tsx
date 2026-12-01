import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Copy, Mail, Shield, UserPlus, Users } from 'lucide-react'
import { INVITABLE_ROLE_CODES } from '@/config/roles'
import { EmptyState } from '@/components/layout/empty-state'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { useFirm } from '@/features/firms/firm-provider'
import { sendInvitationEmail } from '@/lib/send-invitation-email'
import { supabase } from '@/lib/supabase'
import { cn, formatDateTime } from '@/lib/utils'

const inviteSchema = z.object({
  email: z.string().email(),
  roleCode: z.enum(INVITABLE_ROLE_CODES as unknown as [string, ...string[]]),
  message: z.string().max(500).optional(),
})

type InviteValues = z.infer<typeof inviteSchema>

type MemberRow = {
  membership: {
    id: string
    user_id: string
    status: string
    joined_at: string | null
  }
  profile?: { id: string; email: string; full_name: string | null; is_active: boolean }
  roles: string[]
}

export function TeamPanel({ firmId }: { firmId: string }) {
  const queryClient = useQueryClient()
  const { firm, hasPermission } = useFirm()
  const [inviteToken, setInviteToken] = useState<string | null>(null)
  const [inviteEmailStatus, setInviteEmailStatus] = useState<'sent' | 'failed' | 'skipped' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'invited'>('all')

  const membersQuery = useQuery({
    queryKey: ['team', firmId],
    enabled: Boolean(firmId && hasPermission('team.read')),
    queryFn: async () => {
      const { data: memberships, error: membershipError } = await supabase
        .from('firm_memberships')
        .select('id, user_id, status, joined_at')
        .eq('firm_id', firmId)
      if (membershipError) throw membershipError

      const userIds = (memberships ?? []).map((m) => m.user_id)
      const profileMap = new Map<string, MemberRow['profile']>()
      if (userIds.length) {
        const { data: profiles, error: profileError } = await supabase
          .from('profiles')
          .select('id, email, full_name, is_active')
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
        membership: m,
        profile: profileMap.get(m.user_id),
        roles: rolesByMembership.get(m.id) ?? [],
      })) as MemberRow[]
    },
  })

  const stats = useMemo(() => {
    const rows = membersQuery.data ?? []
    const active = rows.filter((r) => r.membership?.status === 'active').length
    const invited = rows.filter((r) => r.membership?.status === 'invited').length
    return { total: rows.length, active, invited }
  }, [membersQuery.data])

  const filtered = useMemo(() => {
    const rows = (membersQuery.data ?? []).map((r) => ({
      ...r,
      roles: r.roles ?? [],
    }))
    if (statusFilter === 'all') return rows
    return rows.filter((r) => r.membership?.status === statusFilter)
  }, [membersQuery.data, statusFilter])

  const form = useForm<InviteValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: '', roleCode: 'lawyer', message: '' },
  })

  const onInvite = form.handleSubmit(async (values) => {
    setError(null)
    setInviteToken(null)
    setInviteEmailStatus(null)
    const { data, error: rpcError } = await supabase.rpc('create_firm_invitation', {
      p_firm_id: firmId,
      p_email: values.email.trim(),
      p_role_code: values.roleCode,
      p_message: values.message?.trim() || undefined,
    })
    if (rpcError) {
      setError(rpcError.message)
      return
    }
    const token = (data as { invitation_token?: string } | null)?.invitation_token
    setInviteToken(token ?? null)
    if (token) {
      const mail = await sendInvitationEmail({
        to: values.email.trim(),
        token,
        firmName: firm?.name,
      })
      setInviteEmailStatus(mail.ok ? 'sent' : mail.skipped ? 'skipped' : 'failed')
      if (!mail.ok && mail.detail && !mail.skipped) {
        setError(`Invitation created. Email not sent: ${mail.detail}`)
      }
    }
    form.reset({ email: '', roleCode: values.roleCode, message: '' })
    await queryClient.invalidateQueries({ queryKey: ['team', firmId] })
  })

  const copyInviteLink = () => {
    if (!inviteToken) return
    void navigator.clipboard.writeText(`${window.location.origin}/invite/accept?token=${inviteToken}`)
  }

  if (!hasPermission('team.read')) {
    return <Alert variant="warning">You do not have permission to view team members.</Alert>
  }

  const canInvite = hasPermission('team.invite')
  const canGovern = hasPermission('governance.read') || hasPermission('team.manage')

  return (
    <div className="workspace-full space-y-6">
      {error ? <Alert variant="error">{error}</Alert> : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-stretch">
        <div className="team-hero">
          <div className="pointer-events-none absolute -right-6 -top-8 opacity-[0.14]">
            <Users className="h-36 w-36" strokeWidth={1} />
          </div>
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-gold/90">Firm team</p>
              <p className="mt-1 font-display text-3xl font-semibold tracking-tight tabular-nums">{stats.active}</p>
              <p className="mt-1 text-sm text-white/75">
                Active members · {stats.total} total{stats.invited ? ` · ${stats.invited} invited` : ''}
              </p>
            </div>
            {canGovern ? (
              <Link
                to={`/app/${firmId}/governance`}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm text-[#f4f2ed] backdrop-blur-sm transition-colors hover:bg-white/10"
              >
                <Shield className="h-4 w-4 text-muted-gold" />
                Roles & access
              </Link>
            ) : null}
          </div>
        </div>
        <div className="flex flex-col justify-center gap-2 rounded-[var(--radius-panel)] border border-dashed border-border/90 bg-surface/80 px-4 py-3 lg:max-w-sm">
          <p className="text-sm text-midnight-navy">
            Invitations are secure, single-use links. Assign a role at invite time; refine permissions under Governance.
          </p>
        </div>
      </div>

      <div className="workflow-pipeline flex flex-wrap items-center gap-2 rounded-[var(--radius-panel)] border border-border/70 bg-warm-ivory/40 px-4 py-2.5 text-xs">
        <span className="workflow-pipeline__step">Invite by email</span>
        <span className="text-muted-gold">→</span>
        <span className="workflow-pipeline__step">Accept secure link</span>
        <span className="text-muted-gold">→</span>
        <span className="workflow-pipeline__step">Adjust roles (governance)</span>
      </div>

      {inviteToken ? (
        <Alert variant="success">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-sm">
              Invitation ready
              {inviteEmailStatus === 'sent'
                ? ' — we emailed the invite link.'
                : inviteEmailStatus === 'failed'
                  ? ' — email failed; copy the link below.'
                  : inviteEmailStatus === 'skipped'
                    ? ' — email not configured; copy the link below.'
                    : ' — share this link:'}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <code className="max-w-md truncate rounded bg-warm-ivory px-2 py-1 text-xs">
                {`${window.location.origin}/invite/accept?token=${inviteToken.slice(0, 24)}…`}
              </code>
              <Button type="button" size="sm" variant="secondary" onClick={copyInviteLink}>
                <Copy className="h-4 w-4" /> Copy
              </Button>
            </div>
          </div>
        </Alert>
      ) : null}

      <div className={cn('grid gap-6', canInvite && 'xl:grid-cols-[1fr_minmax(300px,360px)]')}>
        <section className="ledger-frame flex min-h-[320px] flex-col xl:order-1">
          <div className="ledger-frame__bar">
            <span className="font-display text-base font-semibold">Directory</span>
            <Badge className="border-white/20 bg-white/10 font-normal text-[#f4f2ed]">{filtered.length} shown</Badge>
          </div>
          <div className="ledger-toolbar">
            <span className="text-sm font-medium text-midnight-navy">Filter</span>
            <div className="flex gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'active', label: 'Active' },
                  { id: 'invited', label: 'Invited' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                    statusFilter === opt.id ? 'bg-midnight-navy text-[#f4f2ed]' : 'bg-surface text-muted hover:bg-warm-ivory',
                  )}
                  onClick={() => setStatusFilter(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {membersQuery.isLoading ? (
            <p className="p-8 text-sm text-muted">Loading team…</p>
          ) : membersQuery.error ? (
            <div className="p-8">
              <Alert variant="error">{(membersQuery.error as Error).message}</Alert>
            </div>
          ) : !filtered.length ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8">
              <EmptyState icon={Users} title="No members match" description="Send an invitation to grow your firm workspace." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Roles</th>
                    <th>Status</th>
                    <th>Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(({ membership, profile, roles: roleCodes }) => (
                    <tr key={membership.id}>
                      <td>
                        <span className="font-medium text-midnight-navy">{profile?.full_name ?? '—'}</span>
                        <span className="mt-0.5 block text-xs text-muted">{profile?.email ?? '—'}</span>
                      </td>
                      <td className="max-w-xs">
                        <div className="flex flex-wrap gap-1">
                          {(roleCodes ?? []).length ? (
                            (roleCodes ?? []).map((r) => (
                              <Badge key={r} className="font-normal capitalize">
                                {r.replaceAll('_', ' ')}
                              </Badge>
                            ))
                          ) : (
                            <span className="text-xs text-muted">—</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <Badge
                          className={cn(
                            'capitalize',
                            membership.status === 'active'
                              ? 'border-success/30 bg-success/10 text-success'
                              : 'border-border bg-warm-ivory text-muted',
                          )}
                        >
                          {membership.status}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap text-xs text-muted tabular-nums">
                        {membership.joined_at ? formatDateTime(membership.joined_at) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {canInvite ? (
          <aside className="composer-aside composer-aside--team space-y-4 xl:order-2 xl:sticky xl:top-4 xl:self-start">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-muted-gold/20 text-midnight-navy">
                <Mail className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-lg font-semibold text-midnight-navy">Invite desk</h2>
                <p className="text-xs text-muted">Onboard with role pre-assignment</p>
              </div>
            </div>
            <form className="space-y-3" onSubmit={onInvite}>
              <div>
                <Label htmlFor="inviteEmail" className="text-xs">
                  Email
                </Label>
                <Input id="inviteEmail" type="email" placeholder="colleague@firm.com" {...form.register('email')} />
              </div>
              <div>
                <Label htmlFor="roleCode" className="text-xs">
                  Starting role
                </Label>
                <Select id="roleCode" {...form.register('roleCode')}>
                  {INVITABLE_ROLE_CODES.map((code) => (
                    <option key={code} value={code}>
                      {code.replaceAll('_', ' ')}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="message" className="text-xs">
                  Message (optional)
                </Label>
                <Input id="message" placeholder="Welcome to the workspace…" {...form.register('message')} />
              </div>
              <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
                <UserPlus className="h-4 w-4" /> Create invitation
              </Button>
            </form>
          </aside>
        ) : null}
      </div>
    </div>
  )
}