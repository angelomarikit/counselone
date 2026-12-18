import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Gavel, Shield, Users } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { useFirm } from '@/features/firms/firm-provider'
import { INVITABLE_ROLE_CODES } from '@/config/roles'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

export function GovernancePanel({ firmId }: { firmId: string }) {
  const queryClient = useQueryClient()
  const { hasPermission } = useFirm()
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<'roles' | 'members' | 'matters'>('roles')
  const [selectedMembershipId, setSelectedMembershipId] = useState('')
  const [roleSelection, setRoleSelection] = useState<string[]>([])
  const [matterId, setMatterId] = useState('')
  const [matterUserId, setMatterUserId] = useState('')

  const canView = hasPermission('governance.read') || hasPermission('team.manage')
  const canManageTeam = hasPermission('team.manage')
  const canManageMatter = hasPermission('matter.manage')

  const rolesQuery = useQuery({
    queryKey: ['governance-roles'],
    enabled: canView,
    queryFn: async () => {
      const { data: roles, error: rErr } = await supabase.from('roles').select('id, code, display_name').eq('is_system', true)
      if (rErr) throw rErr
      const { data: perms } = await supabase.from('role_permissions').select('role_id, permission_id')
      const { data: permissions } = await supabase.from('permissions').select('id, code')
      const permMap = new Map((permissions ?? []).map((p) => [p.id, p.code]))
      const byRole = new Map<string, string[]>()
      for (const rp of perms ?? []) {
        const code = permMap.get(rp.permission_id)
        if (!code) continue
        const list = byRole.get(rp.role_id) ?? []
        list.push(code)
        byRole.set(rp.role_id, list)
      }
      return (roles ?? []).map((r) => ({ ...r, permissions: (byRole.get(r.id) ?? []).sort() }))
    },
  })

  const membersQuery = useQuery({
    queryKey: ['governance-members', firmId],
    enabled: canView && Boolean(firmId),
    queryFn: async () => {
      const { data: memberships, error: mErr } = await supabase
        .from('firm_memberships')
        .select('id, user_id, status')
        .eq('firm_id', firmId)
        .in('status', ['active', 'invited'])
      if (mErr) throw mErr
      const ids = (memberships ?? []).map((m) => m.user_id)
      const { data: profiles } = ids.length
        ? await supabase.from('profiles').select('id, full_name, email').in('id', ids)
        : { data: [] }
      const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]))
      const membershipIdsList = (memberships ?? []).map((m) => m.id)
      const { data: mrs } = membershipIdsList.length
        ? await supabase.from('membership_roles').select('membership_id, role_id').in('membership_id', membershipIdsList)
        : { data: [] }
      const { data: roles } = await supabase.from('roles').select('id, code')
      const roleMap = new Map((roles ?? []).map((r) => [r.id, r.code]))
      const membershipIds = new Set((memberships ?? []).map((m) => m.id))
      const rolesByMembership = new Map<string, string[]>()
      for (const mr of mrs ?? []) {
        if (!membershipIds.has(mr.membership_id)) continue
        const code = roleMap.get(mr.role_id)
        if (!code) continue
        const list = rolesByMembership.get(mr.membership_id) ?? []
        list.push(code)
        rolesByMembership.set(mr.membership_id, list)
      }
      return (memberships ?? []).map((m) => ({
        membership: m,
        profile: profileMap.get(m.user_id),
        roles: rolesByMembership.get(m.id) ?? [],
      }))
    },
  })

  const mattersQuery = useQuery({
    queryKey: ['governance-matters', firmId],
    enabled: canManageMatter && tab === 'matters',
    queryFn: async () => {
      const { data } = await supabase
        .from('matters')
        .select('id, reference_number, title, is_restricted, practice_group_id')
        .eq('firm_id', firmId)
        .order('reference_number')
        .limit(150)
      return data ?? []
    },
  })

  const matterMembersQuery = useQuery({
    queryKey: ['governance-matter-members', firmId, matterId],
    enabled: Boolean(matterId) && canManageMatter,
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('matter_members')
        .select('id, user_id, member_role')
        .eq('firm_id', firmId)
        .eq('matter_id', matterId)
      if (qErr) throw qErr
      const ids = (data ?? []).map((m) => m.user_id)
      if (!ids.length) return []
      const { data: profiles } = await supabase.from('profiles').select('id, full_name, email').in('id', ids)
      const map = new Map((profiles ?? []).map((p) => [p.id, p]))
      return (data ?? []).map((m) => ({ ...m, profile: map.get(m.user_id) }))
    },
  })

  const selectedMatter = useMemo(
    () => (mattersQuery.data ?? []).find((m) => m.id === matterId) ?? null,
    [mattersQuery.data, matterId],
  )

  const saveRoles = async () => {
    if (!selectedMembershipId) return
    setError(null)
    const { error: rpcErr } = await supabase.rpc('set_membership_roles', {
      p_firm_id: firmId,
      p_membership_id: selectedMembershipId,
      p_role_codes: roleSelection,
    })
    if (rpcErr) setError(rpcErr.message)
    else {
      await queryClient.invalidateQueries({ queryKey: ['governance-members', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['permissions', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['firm-role-codes', firmId] })
      await queryClient.invalidateQueries({ queryKey: ['team', firmId] })
    }
  }

  const addMatterMember = async () => {
    if (!matterId || !matterUserId) return
    setError(null)
    const { error: rpcErr } = await supabase.rpc('set_matter_team_member', {
      p_firm_id: firmId,
      p_matter_id: matterId,
      p_user_id: matterUserId,
      p_add: true,
    })
    if (rpcErr) setError(rpcErr.message)
    else {
      setMatterUserId('')
      await queryClient.invalidateQueries({ queryKey: ['governance-matter-members', firmId] })
    }
  }

  const removeMatterMember = async (userId: string) => {
    const { error: rpcErr } = await supabase.rpc('set_matter_team_member', {
      p_firm_id: firmId,
      p_matter_id: matterId,
      p_user_id: userId,
      p_add: false,
    })
    if (rpcErr) setError(rpcErr.message)
    else await queryClient.invalidateQueries({ queryKey: ['governance-matter-members', firmId] })
  }

  const toggleRestricted = async (restricted: boolean) => {
    if (!matterId) return
    const { error: rpcErr } = await supabase.rpc('set_matter_restricted', {
      p_firm_id: firmId,
      p_matter_id: matterId,
      p_is_restricted: restricted,
    })
    if (rpcErr) setError(rpcErr.message)
    else {
      await queryClient.invalidateQueries({ queryKey: ['governance-matters', firmId] })
    }
  }

  if (!canView) {
    return <Alert variant="warning">You do not have permission to view firm governance.</Alert>
  }

  const tabs = [
    { id: 'roles' as const, label: 'Role catalog' },
    { id: 'members' as const, label: 'Member roles' },
    { id: 'matters' as const, label: 'Matter access' },
  ]

  return (
    <div className="workspace-full space-y-6">
      {error ? <Alert variant="error">{error}</Alert> : null}

      <div className="reports-hero">
        <div className="relative flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-gold/90">Firm governance</p>
            <p className="font-display text-2xl font-semibold">Roles, permissions and matter access</p>
            <p className="mt-1 text-sm text-white/70">Changes are audited. Restricted matters require explicit team membership.</p>
          </div>
          <Shield className="h-12 w-12 opacity-20" />
        </div>
      </div>

      <div className="flex flex-wrap gap-1 rounded-lg border border-border/80 bg-warm-ivory/50 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            className={cn('kind-pill flex-1 sm:flex-none', tab === t.id && 'kind-pill--active')}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'roles' ? (
        <section className="ledger-frame overflow-hidden">
          <div className="ledger-frame__bar">
            <span className="flex items-center gap-2 font-display text-base font-semibold">
              <Gavel className="h-4 w-4" /> System roles
            </span>
          </div>
          <div className="overflow-x-auto p-4">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Role</th>
                  <th>Permissions (sample)</th>
                </tr>
              </thead>
              <tbody>
                {(rolesQuery.data ?? []).map((r) => (
                  <tr key={r.id}>
                    <td className="font-medium text-slate-teal">{r.display_name}</td>
                    <td className="text-xs text-muted">
                      {r.permissions.slice(0, 8).join(', ')}
                      {r.permissions.length > 8 ? ` +${r.permissions.length - 8} more` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {tab === 'members' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="ledger-frame overflow-hidden">
            <div className="ledger-frame__bar">
              <span className="font-display text-base font-semibold">Memberships</span>
            </div>
            <ul className="divide-y divide-border/60">
              {(membersQuery.data ?? []).map(({ membership, profile, roles }) => (
                <li key={membership.id}>
                  <button
                    type="button"
                    className={cn(
                      'flex w-full flex-col gap-1 px-4 py-3 text-left hover:bg-warm-ivory/50',
                      selectedMembershipId === membership.id && 'bg-slate-teal/8',
                    )}
                    onClick={() => {
                      setSelectedMembershipId(membership.id)
                      setRoleSelection(roles)
                    }}
                  >
                    <span className="font-medium">{profile?.full_name ?? profile?.email}</span>
                    <span className="text-xs text-muted capitalize">{membership.status}</span>
                    <span className="text-xs text-slate-teal">{roles.join(', ') || 'No roles'}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <aside className="composer-aside composer-aside--trust space-y-3">
            <h3 className="font-display text-lg font-semibold text-midnight-navy">Assign roles</h3>
            {!canManageTeam ? (
              <p className="text-sm text-muted">Requires `team.manage`.</p>
            ) : !selectedMembershipId ? (
              <p className="text-sm text-muted">Select a member.</p>
            ) : (
              <>
                <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-border/70 p-3">
                  {INVITABLE_ROLE_CODES.map((code) => {
                    const checked = roleSelection.includes(code)
                    return (
                      <label key={code} className="flex cursor-pointer items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setRoleSelection((prev) =>
                              checked ? prev.filter((c) => c !== code) : [...prev, code],
                            )
                          }
                        />
                        <span className="capitalize">{code.replaceAll('_', ' ')}</span>
                      </label>
                    )
                  })}
                </div>
                <Button type="button" className="w-full" onClick={() => void saveRoles()}>
                  Save roles
                </Button>
              </>
            )}
          </aside>
        </div>
      ) : null}

      {tab === 'matters' ? (
        !canManageMatter ? (
          <Alert variant="warning">Matter access controls require `matter.manage`.</Alert>
        ) : (
          <MatterAccessSection
            matters={mattersQuery.data ?? []}
            matterId={matterId}
            setMatterId={setMatterId}
            selectedMatter={selectedMatter}
            members={matterMembersQuery.data ?? []}
            firmMembers={membersQuery.data ?? []}
            matterUserId={matterUserId}
            setMatterUserId={setMatterUserId}
            onAdd={() => void addMatterMember()}
            onRemove={(uid) => void removeMatterMember(uid)}
            onToggleRestricted={(v) => void toggleRestricted(v)}
          />
        )
      ) : null}
    </div>
  )
}

function MatterAccessSection(props: {
  matters: { id: string; reference_number: string; title: string; is_restricted: boolean }[]
  matterId: string
  setMatterId: (v: string) => void
  selectedMatter: { is_restricted: boolean } | null
  members: { id: string; user_id: string; member_role: string; profile?: { full_name: string | null; email: string } }[]
  firmMembers: { membership: { user_id: string }; profile?: { full_name: string | null; email: string } }[]
  matterUserId: string
  setMatterUserId: (v: string) => void
  onAdd: () => void
  onRemove: (userId: string) => void
  onToggleRestricted: (restricted: boolean) => void
}) {
  const memberIds = new Set(props.members.map((m) => m.user_id))
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_minmax(280px,360px)]">
      <section className="ledger-frame overflow-hidden">
        <div className="ledger-frame__bar">
          <span className="font-display text-base font-semibold">Matters</span>
        </div>
        <div className="ledger-toolbar">
          <Label className="sr-only">Matter</Label>
          <Select value={props.matterId} onChange={(e) => props.setMatterId(e.target.value)}>
            <option value="">Select matter…</option>
            {props.matters.map((m) => (
              <option key={m.id} value={m.id}>
                {m.reference_number}
              </option>
            ))}
          </Select>
          {props.selectedMatter ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => props.onToggleRestricted(!props.selectedMatter!.is_restricted)}
            >
              {props.selectedMatter.is_restricted ? 'Clear restricted flag' : 'Mark restricted'}
            </Button>
          ) : null}
        </div>
        {props.matterId ? (
          <ul className="space-y-2 p-4">
            {props.members.map((m) => (
              <li key={m.id} className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2 text-sm">
                <span>
                  <Users className="mr-1 inline h-3.5 w-3.5 text-muted" />
                  {m.profile?.full_name ?? m.profile?.email} · {m.member_role}
                </span>
                <Button type="button" size="sm" variant="secondary" onClick={() => props.onRemove(m.user_id)}>
                  Remove
                </Button>
              </li>
            ))}
            {!props.members.length ? <li className="text-sm text-muted">No explicit team members — restricted access uses matter.manage only.</li> : null}
          </ul>
        ) : (
          <p className="p-6 text-sm text-muted">Choose a matter to manage team access.</p>
        )}
      </section>
      <aside className="composer-aside space-y-3">
        <h3 className="font-display text-lg font-semibold">Add to matter team</h3>
        <Select value={props.matterUserId} onChange={(e) => props.setMatterUserId(e.target.value)}>
          <option value="">Firm member…</option>
          {props.firmMembers
            .filter((m) => !memberIds.has(m.membership.user_id))
            .map((m) => (
              <option key={m.membership.user_id} value={m.membership.user_id}>
                {m.profile?.full_name ?? m.profile?.email}
              </option>
            ))}
        </Select>
        <Button type="button" className="w-full" disabled={!props.matterId || !props.matterUserId} onClick={props.onAdd}>
          Add member
        </Button>
        {props.selectedMatter?.is_restricted ? (
          <Badge className="border-warning/40 bg-warning/10 text-warning">Restricted — non-team users denied</Badge>
        ) : null}
      </aside>
    </div>
  )
}