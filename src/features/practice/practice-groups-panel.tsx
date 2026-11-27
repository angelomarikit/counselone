import { type ReactNode, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, Layers, MapPin, Plus, Users } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { EmptyState } from '@/components/layout/empty-state'
import { useFirm } from '@/features/firms/firm-provider'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

type GroupRow = {
  id: string
  name: string
  code: string
  description: string | null
  office_id: string | null
  practice_area_id: string | null
  memberCount: number
}

type DeskMode = 'office' | 'group' | 'matter'

export function PracticeGroupsPanel({ firmId }: { firmId: string }) {
  const queryClient = useQueryClient()
  const { hasPermission } = useFirm()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [deskMode, setDeskMode] = useState<DeskMode>('office')
  const [selectedGroupId, setSelectedGroupId] = useState('')
  const [officeForm, setOfficeForm] = useState({ name: '', code: '', city: '' })
  const [groupForm, setGroupForm] = useState({
    name: '',
    code: '',
    office_id: '',
    practice_area_id: '',
    description: '',
  })
  const [memberUserId, setMemberUserId] = useState('')
  const [matterId, setMatterId] = useState('')

  const officesQuery = useQuery({
    queryKey: ['offices', firmId],
    enabled: hasPermission('practice.read'),
    queryFn: async () => {
      const { data, error: qErr } = await supabase.from('offices').select('*').eq('firm_id', firmId).order('name')
      if (qErr) throw qErr
      return data ?? []
    },
  })

  const areasQuery = useQuery({
    queryKey: ['practice-areas', firmId],
    enabled: hasPermission('practice.read'),
    queryFn: async () => {
      const { data } = await supabase.from('practice_areas').select('id, name, code').eq('firm_id', firmId)
      return data ?? []
    },
  })

  const groupsQuery = useQuery({
    queryKey: ['practice-groups', firmId],
    enabled: hasPermission('practice.read'),
    queryFn: async () => {
      const { data: groups, error: gErr } = await supabase
        .from('practice_groups')
        .select('id, name, code, description, office_id, practice_area_id')
        .eq('firm_id', firmId)
        .order('name')
      if (gErr) throw gErr
      const { data: members } = await supabase.from('practice_group_members').select('practice_group_id').eq('firm_id', firmId)
      const counts = new Map<string, number>()
      for (const m of members ?? []) {
        counts.set(m.practice_group_id, (counts.get(m.practice_group_id) ?? 0) + 1)
      }
      return (groups ?? []).map((g) => ({
        ...g,
        memberCount: counts.get(g.id) ?? 0,
      })) as GroupRow[]
    },
  })

  const membersQuery = useQuery({
    queryKey: ['practice-group-members', firmId, selectedGroupId],
    enabled: Boolean(selectedGroupId) && hasPermission('practice.read'),
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('practice_group_members')
        .select('id, user_id, member_title')
        .eq('firm_id', firmId)
        .eq('practice_group_id', selectedGroupId)
      if (qErr) throw qErr
      const ids = (data ?? []).map((m) => m.user_id)
      if (!ids.length) return []
      const { data: profiles } = await supabase.from('profiles').select('id, full_name, email').in('id', ids)
      const map = new Map((profiles ?? []).map((p) => [p.id, p]))
      return (data ?? []).map((m) => ({ ...m, profile: map.get(m.user_id) }))
    },
  })

  const firmMembersQuery = useQuery({
    queryKey: ['practice-firm-members', firmId],
    enabled: hasPermission('practice.manage'),
    queryFn: async () => {
      const { data: memberships } = await supabase
        .from('firm_memberships')
        .select('user_id')
        .eq('firm_id', firmId)
        .eq('status', 'active')
      const ids = (memberships ?? []).map((m) => m.user_id)
      if (!ids.length) return []
      const { data: profiles } = await supabase.from('profiles').select('id, full_name, email').in('id', ids)
      return profiles ?? []
    },
  })

  const mattersQuery = useQuery({
    queryKey: ['practice-matters', firmId],
    enabled: hasPermission('matter.manage'),
    queryFn: async () => {
      const { data } = await supabase
        .from('matters')
        .select('id, reference_number, title, practice_group_id')
        .eq('firm_id', firmId)
        .order('reference_number')
        .limit(200)
      return data ?? []
    },
  })

  const stats = useMemo(() => {
    const offices = officesQuery.data?.length ?? 0
    const groups = groupsQuery.data?.length ?? 0
    const members = (groupsQuery.data ?? []).reduce((s, g) => s + g.memberCount, 0)
    return { offices, groups, members }
  }, [officesQuery.data, groupsQuery.data])

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['offices', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['practice-groups', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['practice-group-members', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['practice-matters', firmId] })
  }

  const saveOffice = async () => {
    if (!officeForm.name.trim() || !officeForm.code.trim()) {
      setError('Office name and code are required.')
      return
    }
    setBusy(true)
    setError(null)
    const { error: rpcErr } = await supabase.rpc('upsert_office', {
      p_firm_id: firmId,
      p_name: officeForm.name.trim(),
      p_code: officeForm.code.trim(),
      p_city: officeForm.city.trim() || undefined,
    })
    setBusy(false)
    if (rpcErr) setError(rpcErr.message)
    else {
      setOfficeForm({ name: '', code: '', city: '' })
      setDeskMode('group')
      await refresh()
    }
  }

  const saveGroup = async () => {
    if (!groupForm.name.trim() || !groupForm.code.trim()) {
      setError('Group name and code are required.')
      return
    }
    setBusy(true)
    setError(null)
    const { data, error: rpcErr } = await supabase.rpc('upsert_practice_group', {
      p_firm_id: firmId,
      p_name: groupForm.name.trim(),
      p_code: groupForm.code.trim(),
      p_office_id: groupForm.office_id || undefined,
      p_practice_area_id: groupForm.practice_area_id || undefined,
      p_description: groupForm.description.trim() || undefined,
    })
    setBusy(false)
    if (rpcErr) setError(rpcErr.message)
    else {
      setGroupForm({ name: '', code: '', office_id: '', practice_area_id: '', description: '' })
      if (data) setSelectedGroupId(String(data))
      await refresh()
    }
  }

  const toggleMember = async (userId: string, add: boolean) => {
    if (!selectedGroupId) return
    setError(null)
    const { error: rpcErr } = await supabase.rpc('set_practice_group_member', {
      p_firm_id: firmId,
      p_group_id: selectedGroupId,
      p_user_id: userId,
      p_add: add,
    })
    if (rpcErr) setError(rpcErr.message)
    else await refresh()
  }

  const assignMatter = async () => {
    if (!matterId || !selectedGroupId) {
      setError('Select a matter and practice group.')
      return
    }
    setBusy(true)
    setError(null)
    const group = groupsQuery.data?.find((g) => g.id === selectedGroupId)
    const { error: rpcErr } = await supabase.rpc('assign_matter_practice_group', {
      p_firm_id: firmId,
      p_matter_id: matterId,
      p_practice_group_id: selectedGroupId,
      p_office_id: group?.office_id ?? undefined,
    })
    setBusy(false)
    if (rpcErr) setError(rpcErr.message)
    else {
      setMatterId('')
      await refresh()
    }
  }

  if (!hasPermission('practice.read')) {
    return <Alert variant="warning">You do not have permission to view practice groups.</Alert>
  }

  const groups = groupsQuery.data ?? []
  const offices = officesQuery.data ?? []
  const canManage = hasPermission('practice.manage')
  const selectedGroup = groups.find((g) => g.id === selectedGroupId)

  return (
    <div className="workspace-full space-y-6">
      {error ? <Alert variant="error">{error}</Alert> : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-stretch">
        <div className="practice-hero">
          <div className="pointer-events-none absolute -right-4 -top-6 opacity-[0.12]">
            <Building2 className="h-40 w-40" strokeWidth={1} />
          </div>
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/65">Organization</p>
              <p className="mt-1 font-display text-3xl font-semibold tracking-tight">{stats.groups}</p>
              <p className="mt-1 text-sm text-white/75">
                Practice groups · {stats.offices} office{stats.offices === 1 ? '' : 's'} · {stats.members} memberships
              </p>
            </div>
            {selectedGroup ? (
              <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm">
                <p className="text-[10px] uppercase tracking-wider text-white/60">Selected</p>
                <p className="font-medium text-[#f4f2ed]">{selectedGroup.name}</p>
                <p className="text-sm text-white/70">{selectedGroup.memberCount} members</p>
              </div>
            ) : null}
          </div>
        </div>
        <div className="flex flex-col justify-center gap-2 rounded-[var(--radius-panel)] border border-dashed border-border/90 bg-surface/80 px-4 py-3 lg:max-w-xs">
          <p className="text-sm text-midnight-navy">
            Group membership scopes matter visibility. Assign matters after you add team members.
          </p>
        </div>
      </div>

      <div className="workflow-pipeline flex flex-wrap items-center gap-2 rounded-[var(--radius-panel)] border border-border/70 bg-warm-ivory/40 px-4 py-2.5 text-xs">
        <span className="workflow-pipeline__step">Office</span>
        <span className="text-slate-teal/70">→</span>
        <span className="workflow-pipeline__step">Practice group</span>
        <span className="text-slate-teal/70">→</span>
        <span className="workflow-pipeline__step">Members</span>
        <span className="text-slate-teal/70">→</span>
        <span className="workflow-pipeline__step">Link matter</span>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_minmax(300px,360px)]">
        <section className="ledger-frame flex min-h-[380px] flex-col xl:order-1">
          <div className="ledger-frame__bar">
            <span className="font-display text-base font-semibold">Register</span>
            <Badge className="border-white/20 bg-white/10 font-normal text-[#f4f2ed]">
              {offices.length} offices · {groups.length} groups
            </Badge>
          </div>

          {offices.length > 0 ? (
            <div className="ledger-toolbar border-b-0 pb-0">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">Offices</span>
              <div className="flex flex-wrap gap-2">
                {offices.map((o) => (
                  <span key={o.id} className="office-chip">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-teal" aria-hidden />
                    <span className="font-medium text-midnight-navy">{o.name}</span>
                    <span className="text-muted">{o.code}</span>
                    {o.city ? <span className="text-muted">· {o.city}</span> : null}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {groupsQuery.isLoading ? (
            <p className="p-8 text-sm text-muted">Loading…</p>
          ) : !groups.length ? (
            <div className="flex flex-1 flex-col items-center justify-center border-t border-dashed border-border/60 bg-warm-ivory/20 p-10">
              <EmptyState
                icon={Layers}
                title="No practice groups yet"
                description={
                  offices.length
                    ? 'Create a practice group, add members, then link matters.'
                    : 'Start with an office location, then add your first practice group.'
                }
              />
              {canManage ? (
                <Button type="button" className="mt-6" onClick={() => setDeskMode(offices.length ? 'group' : 'office')}>
                  <Plus className="h-4 w-4" /> {offices.length ? 'Create practice group' : 'Add first office'}
                </Button>
              ) : null}
            </div>
          ) : (
            <>
              <div className="grid gap-3 border-t border-border/60 p-4 sm:grid-cols-2 lg:grid-cols-3">
                {groups.map((g) => {
                  const active = selectedGroupId === g.id
                  const office = offices.find((o) => o.id === g.office_id)
                  const area = (areasQuery.data ?? []).find((a) => a.id === g.practice_area_id)
                  return (
                    <button
                      key={g.id}
                      type="button"
                      className={cn('trust-account-card', active && 'trust-account-card--active')}
                      onClick={() => setSelectedGroupId(g.id)}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 text-left">
                          <p className="font-semibold text-slate-teal">{g.code}</p>
                          <p className="truncate font-medium text-midnight-navy">{g.name}</p>
                        </div>
                        <Badge className="shrink-0 tabular-nums">{g.memberCount}</Badge>
                      </div>
                      {office ? <p className="text-xs text-muted">{office.name}</p> : null}
                      {area ? <p className="text-[10px] uppercase tracking-wide text-muted">{area.name}</p> : null}
                    </button>
                  )
                })}
              </div>

              {selectedGroupId ? (
                <div className="flex flex-col gap-3 border-t border-border/60 p-4">
                  <div className="ledger-toolbar rounded-lg border border-border/60 bg-warm-ivory/30">
                    <span className="flex items-center gap-2 text-sm font-medium text-midnight-navy">
                      <Users className="h-4 w-4" /> Group members
                    </span>
                    {canManage ? (
                      <MemberPicker
                        profiles={firmMembersQuery.data ?? []}
                        currentIds={new Set((membersQuery.data ?? []).map((m) => m.user_id))}
                        memberUserId={memberUserId}
                        setMemberUserId={setMemberUserId}
                        onAdd={() => memberUserId && void toggleMember(memberUserId, true)}
                      />
                    ) : null}
                  </div>
                  <ul className="space-y-2 text-sm">
                    {(membersQuery.data ?? []).map((m) => (
                      <li
                        key={m.id}
                        className="flex items-center justify-between rounded-xl border border-border/70 bg-surface px-3 py-2.5 shadow-(--shadow-card)"
                      >
                        <span>
                          <span className="font-medium text-midnight-navy">
                            {m.profile?.full_name ?? m.profile?.email ?? m.user_id}
                          </span>
                          {m.member_title ? <span className="text-muted"> · {m.member_title}</span> : null}
                        </span>
                        {canManage ? (
                          <Button type="button" size="sm" variant="secondary" onClick={() => void toggleMember(m.user_id, false)}>
                            Remove
                          </Button>
                        ) : null}
                      </li>
                    ))}
                    {!membersQuery.data?.length ? (
                      <li className="rounded-lg border border-dashed border-border/80 px-3 py-4 text-center text-muted">
                        Add firm members to this group from the picker above.
                      </li>
                    ) : null}
                  </ul>
                </div>
              ) : (
                <p className="p-8 text-center text-sm text-muted">Select a group card to manage members.</p>
              )}
            </>
          )}
        </section>

        {canManage ? (
          <aside className="composer-aside composer-aside--practice space-y-4 xl:order-2 xl:sticky xl:top-4 xl:self-start">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-teal/15">
                <Building2 className="h-5 w-5 text-midnight-navy" />
              </span>
              <div>
                <h2 className="font-display text-lg font-semibold text-midnight-navy">Structure desk</h2>
                <p className="text-xs text-muted">Step through setup</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1 rounded-lg border border-border/80 bg-warm-ivory/50 p-1">
              {(
                [
                  { id: 'office' as const, label: 'Office' },
                  { id: 'group' as const, label: 'Group' },
                  { id: 'matter' as const, label: 'Matter' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={cn('kind-pill text-[10px] sm:text-xs', deskMode === t.id && 'kind-pill--active')}
                  onClick={() => setDeskMode(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {deskMode === 'office' ? (
              <FormSection title="New office">
                <Field label="Name">
                  <Input placeholder="Manila HQ" value={officeForm.name} onChange={(e) => setOfficeForm((s) => ({ ...s, name: e.target.value }))} />
                </Field>
                <Field label="Code">
                  <Input placeholder="mnl" value={officeForm.code} onChange={(e) => setOfficeForm((s) => ({ ...s, code: e.target.value }))} />
                </Field>
                <Field label="City">
                  <Input placeholder="Optional" value={officeForm.city} onChange={(e) => setOfficeForm((s) => ({ ...s, city: e.target.value }))} />
                </Field>
                <Button type="button" className="w-full" loading={busy} onClick={() => void saveOffice()}>
                  <Plus className="h-4 w-4" /> Save office
                </Button>
              </FormSection>
            ) : null}

            {deskMode === 'group' ? (
              <FormSection title="New practice group">
                <Field label="Name">
                  <Input value={groupForm.name} onChange={(e) => setGroupForm((s) => ({ ...s, name: e.target.value }))} placeholder="Litigation" />
                </Field>
                <Field label="Code">
                  <Input value={groupForm.code} onChange={(e) => setGroupForm((s) => ({ ...s, code: e.target.value }))} placeholder="lit" />
                </Field>
                <Field label="Office">
                  <Select value={groupForm.office_id} onChange={(e) => setGroupForm((s) => ({ ...s, office_id: e.target.value }))}>
                    <option value="">Optional</option>
                    {offices.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Practice area">
                  <Select value={groupForm.practice_area_id} onChange={(e) => setGroupForm((s) => ({ ...s, practice_area_id: e.target.value }))}>
                    <option value="">Optional</option>
                    {(areasQuery.data ?? []).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Description">
                  <Input
                    value={groupForm.description}
                    onChange={(e) => setGroupForm((s) => ({ ...s, description: e.target.value }))}
                    placeholder="Optional"
                  />
                </Field>
                <Button type="button" className="w-full" loading={busy} onClick={() => void saveGroup()}>
                  <Layers className="h-4 w-4" /> Create group
                </Button>
              </FormSection>
            ) : null}

            {deskMode === 'matter' && hasPermission('matter.manage') ? (
              <FormSection title="Link matter">
                {!selectedGroupId ? (
                  <p className="text-xs text-muted">Select a group in the register first.</p>
                ) : (
                  <>
                    <Field label="Matter">
                      <Select value={matterId} onChange={(e) => setMatterId(e.target.value)}>
                        <option value="">Choose matter…</option>
                        {(mattersQuery.data ?? []).map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.reference_number}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Button type="button" variant="secondary" className="w-full" loading={busy} onClick={() => void assignMatter()}>
                      Apply to group
                    </Button>
                  </>
                )}
              </FormSection>
            ) : null}
          </aside>
        ) : null}
      </div>
    </div>
  )
}

function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-teal">{title}</p>
      {children}
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <Label className="mb-1 block text-xs font-medium text-midnight-navy/80">{label}</Label>
      {children}
    </div>
  )
}

function MemberPicker({
  profiles,
  currentIds,
  memberUserId,
  setMemberUserId,
  onAdd,
}: {
  profiles: { id: string; full_name: string | null; email: string }[]
  currentIds: Set<string>
  memberUserId: string
  setMemberUserId: (v: string) => void
  onAdd: () => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={memberUserId} onChange={(e) => setMemberUserId(e.target.value)}>
        <option value="">Add member…</option>
        {profiles
          .filter((p) => !currentIds.has(p.id))
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name ?? p.email}
            </option>
          ))}
      </Select>
      <Button type="button" size="sm" disabled={!memberUserId} onClick={onAdd}>
        Add
      </Button>
    </div>
  )
}