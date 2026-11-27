import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Building2, Gavel, Scale, User, UserPlus, X } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { SaveSuccessModal } from '@/components/ui/save-success-modal'
import { SAVE_SUCCESS, formatUserError } from '@/lib/user-messages'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { matterFormSchema, matterStatuses, type MatterFormValues } from '@/lib/validations/matter'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import { useFirm } from '@/features/firms/firm-provider'

const CASE_TYPES = [
  { value: '', label: 'Select…' },
  { value: 'civil', label: 'Civil' },
  { value: 'criminal', label: 'Criminal' },
  { value: 'labor', label: 'Labor' },
  { value: 'family', label: 'Family / Relations' },
  { value: 'administrative', label: 'Administrative' },
  { value: 'special_civil', label: 'Special civil action' },
  { value: 'intellectual_property', label: 'Intellectual property' },
  { value: 'other', label: 'Other' },
]

const COURT_TYPES = [
  { value: '', label: 'Select…' },
  { value: 'mtc', label: 'Metropolitan / Municipal Trial Court' },
  { value: 'rtc', label: 'Regional Trial Court' },
  { value: 'sandiganbayan', label: 'Sandiganbayan' },
  { value: 'ca', label: 'Court of Appeals' },
  { value: 'sc', label: 'Supreme Court' },
  { value: 'quasi_judicial', label: 'Quasi-judicial body' },
  { value: 'other', label: 'Other tribunal' },
]

type PendingParty = {
  contact_id: string
  display_name: string
  kind: 'person' | 'organization'
  party_role: 'client' | 'opposing_party' | 'related_party' | 'other'
}

type TeamMemberOption = {
  user_id: string
  label: string
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 border-b border-border/70 pb-6 last:border-0">
      <h3 className="text-[11px] font-bold tracking-[0.14em] text-muted uppercase">{title}</h3>
      {children}
    </section>
  )
}

export function MatterCreateForm({
  firmId,
  onCreated,
  onCancel,
}: {
  firmId: string
  onCreated: (matterId: string) => void
  onCancel: () => void
}) {
  const { hasPermission } = useFirm()
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<{ title: string; message: string; matterId: string } | null>(null)
  const canCreateContact = hasPermission('contact.create')
  const [parties, setParties] = useState<PendingParty[]>([])
  const [existingContactId, setExistingContactId] = useState('')
  const [inlineContact, setInlineContact] = useState<{
    mode: 'person' | 'company' | null
    name: string
    org: string
  }>({ mode: null, name: '', org: '' })

  const form = useForm<MatterFormValues>({
    resolver: zodResolver(matterFormSchema),
    defaultValues: {
      title: '',
      description: '',
      status: 'active',
      matter_category: 'litigation',
      client_role: 'unknown',
      practice_area_id: '',
      client_contact_id: '',
      lead_lawyer_user_id: '',
      paralegal_user_id: '',
      court_name: '',
      court_branch: '',
      court_city: '',
      court_province: '',
      case_type: '',
      court_type: '',
      docket_number: '',
      jurisdiction: 'Metro Manila, Philippines',
      is_restricted: false,
    },
  })

  const matterCategory = form.watch('matter_category')
  const clientRole = form.watch('client_role')

  const areasQuery = useQuery({
    queryKey: ['practice-areas', firmId],
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('practice_areas')
        .select('id, name')
        .eq('firm_id', firmId)
        .eq('is_active', true)
        .order('name')
      if (qErr) throw qErr
      return data ?? []
    },
  })

  const contactsQuery = useQuery({
    queryKey: ['contacts-options', firmId],
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('contacts')
        .select('id, display_name, kind')
        .eq('firm_id', firmId)
        .is('archived_at', null)
        .order('display_name')
      if (qErr) throw qErr
      return data ?? []
    },
  })

  const teamQuery = useQuery({
    queryKey: ['matter-create-team', firmId],
    queryFn: async () => {
      const { data: memberships, error: mErr } = await supabase
        .from('firm_memberships')
        .select('user_id')
        .eq('firm_id', firmId)
        .eq('status', 'active')
      if (mErr) throw mErr
      const userIds = (memberships ?? []).map((m) => m.user_id)
      if (!userIds.length) return [] as TeamMemberOption[]
      const { data: profiles, error: pErr } = await supabase
        .from('profiles')
        .select('id, full_name, email')
        .in('id', userIds)
      if (pErr) throw pErr
      return (profiles ?? []).map((p) => ({
        user_id: p.id,
        label: (p.full_name?.trim() || p.email || 'Team member') as string,
      })) as TeamMemberOption[]
    },
  })

  const quickTeam = useMemo(() => (teamQuery.data ?? []).slice(0, 6), [teamQuery.data])

  const addExistingContact = () => {
    if (!existingContactId) return
    const c = contactsQuery.data?.find((row) => row.id === existingContactId)
    if (!c) return
    if (parties.some((p) => p.contact_id === c.id)) return
    setParties((prev) => [
      ...prev,
      {
        contact_id: c.id,
        display_name: c.display_name,
        kind: c.kind as 'person' | 'organization',
        party_role: 'client',
      },
    ])
    setExistingContactId('')
  }

  const saveInlineContact = async () => {
    const kind = inlineContact.mode === 'company' ? 'organization' : 'person'
    const name =
      kind === 'organization'
        ? inlineContact.org.trim() || inlineContact.name.trim()
        : inlineContact.name.trim()
    if (name.length < 2) return
    const { data: user } = await supabase.auth.getUser()
    const { data: inserted, error: insErr } = await supabase
      .from('contacts')
      .insert({
        firm_id: firmId,
        kind,
        display_name: name,
        organization_name: kind === 'organization' ? name : null,
        is_client: true,
        created_by: user.user?.id ?? null,
      })
      .select('id, display_name, kind')
      .single()
    if (insErr || !inserted) {
      setError(formatUserError(insErr, 'Could not add this contact. Check the details and try again.'))
      return
    }
    setParties((prev) => [
      ...prev,
      {
        contact_id: inserted.id,
        display_name: inserted.display_name,
        kind: inserted.kind as 'person' | 'organization',
        party_role: 'client',
      },
    ])
    setInlineContact({ mode: null, name: '', org: '' })
    await contactsQuery.refetch()
  }

  const removeParty = (contactId: string) => {
    setParties((prev) => prev.filter((p) => p.contact_id !== contactId))
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null)
    const { data: refData, error: refErr } = await supabase.rpc('next_matter_reference', {
      p_firm_id: firmId,
    })
    if (refErr) {
      setError(formatUserError(refErr, 'Could not create this case. Please try again.'))
      return
    }
    const reference_number = refData as string
    const { data: user } = await supabase.auth.getUser()
    const primaryClient =
      parties.find((p) => p.party_role === 'client')?.contact_id || values.client_contact_id || null
    const leadId = values.lead_lawyer_user_id || null

    const { data: inserted, error: insErr } = await supabase
      .from('matters')
      .insert({
        firm_id: firmId,
        reference_number,
        title: values.title.trim(),
        description: values.description?.trim() || null,
        status: values.status,
        matter_category: values.matter_category,
        client_role: values.client_role,
        practice_area_id: values.practice_area_id || null,
        client_contact_id: primaryClient,
        responsible_user_id: leadId,
        court_name: values.court_name?.trim() || null,
        court_branch: values.court_branch?.trim() || null,
        court_city: values.court_city?.trim() || null,
        court_province: values.court_province?.trim() || null,
        case_type: values.case_type?.trim() || null,
        court_type: values.court_type?.trim() || null,
        docket_number: values.docket_number?.trim() || null,
        jurisdiction: values.jurisdiction?.trim() || null,
        is_restricted: values.is_restricted,
        created_by: user.user?.id ?? null,
      })
      .select('id')
      .single()

    if (insErr || !inserted) {
      setError(formatUserError(insErr, 'Could not create this case. Check required fields and try again.'))
      return
    }

    const matterId = inserted.id

    for (const party of parties) {
      await supabase.from('matter_parties').insert({
        firm_id: firmId,
        matter_id: matterId,
        contact_id: party.contact_id,
        party_role: party.party_role,
      })
    }

    const teamInserts: { user_id: string; member_role: string }[] = []
    if (leadId) teamInserts.push({ user_id: leadId, member_role: 'lead_lawyer' })
    if (values.paralegal_user_id) teamInserts.push({ user_id: values.paralegal_user_id, member_role: 'paralegal' })
    for (const t of teamInserts) {
      await supabase.from('matter_members').insert({
        firm_id: firmId,
        matter_id: matterId,
        user_id: t.user_id,
        member_role: t.member_role,
        assigned_by: user.user?.id ?? null,
      })
    }

    await supabase.rpc('log_audit_event', {
      p_firm_id: firmId,
      p_action: 'matter.created',
      p_entity_type: 'matter',
      p_entity_id: matterId,
      p_metadata: { reference_number },
    })

    const saved = SAVE_SUCCESS.caseCreated(values.title.trim())
    setSuccess({ ...saved, matterId })
  })

  return (
  <>
    <SaveSuccessModal
      open={Boolean(success)}
      title={success?.title ?? ''}
      message={success?.message}
      onClose={() => {
        const id = success?.matterId
        setSuccess(null)
        if (id) onCreated(id)
      }}
    />
    <form className="space-y-6" onSubmit={onSubmit}>
      {error ? <Alert variant="error">{error}</Alert> : null}

      <Section title="Case information">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <Label htmlFor="case-title">Case title</Label>
            <Input
              id="case-title"
              className="h-11"
              placeholder="e.g. Juan Dela Cruz v. Maria Santos"
              {...form.register('title')}
            />
            {form.formState.errors.title ? (
              <p className="mt-1 text-xs text-deep-burgundy">{form.formState.errors.title.message}</p>
            ) : null}
          </div>
          <div>
            <Label htmlFor="docket">Docket / case number</Label>
            <Input id="docket" placeholder="Civil Case No. 12345" {...form.register('docket_number')} />
          </div>
          <div>
            <Label htmlFor="mstatus">Status</Label>
            <Select id="mstatus" {...form.register('status')}>
              {matterStatuses.map((s) => (
                <option key={s} value={s}>
                  {s === 'on_hold' ? 'On hold' : s.charAt(0).toUpperCase() + s.slice(1)}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Section>

      <Section title="Contacts">
        {canCreateContact ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setInlineContact({ mode: 'person', name: '', org: '' })}
            >
              <UserPlus className="h-3.5 w-3.5" /> Person
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setInlineContact({ mode: 'company', name: '', org: '' })}
            >
              <Building2 className="h-3.5 w-3.5" /> Company
            </Button>
          </div>
        ) : null}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <Label>Existing contact</Label>
            <Select value={existingContactId} onChange={(e) => setExistingContactId(e.target.value)}>
              <option value="">Select contact…</option>
              {(contactsQuery.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.display_name}
                </option>
              ))}
            </Select>
          </div>
          <Button type="button" variant="ghost" size="sm" className="shrink-0" onClick={addExistingContact}>
            Add
          </Button>
        </div>
        {inlineContact.mode ? (
          <div className="grid gap-3 rounded-lg border border-border bg-warm-ivory/50 p-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <div>
              <Label>{inlineContact.mode === 'company' ? 'Company name' : 'Person name'}</Label>
              <Input
                value={inlineContact.mode === 'company' ? inlineContact.org : inlineContact.name}
                onChange={(e) =>
                  setInlineContact((s) =>
                    s.mode === 'company' ? { ...s, org: e.target.value } : { ...s, name: e.target.value },
                  )
                }
                placeholder={inlineContact.mode === 'company' ? 'Acme Corporation' : 'Juan Dela Cruz'}
              />
            </div>
            <div className="flex gap-2">
              <Button type="button" size="sm" onClick={() => void saveInlineContact()}>
                Save contact
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setInlineContact({ mode: null, name: '', org: '' })}>
                Cancel
              </Button>
            </div>
          </div>
        ) : null}
        {parties.length ? (
          <ul className="divide-y divide-border rounded-md border border-border bg-surface">
            {parties.map((p) => (
              <li key={p.contact_id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="flex items-center gap-2 truncate">
                  {p.kind === 'organization' ? (
                    <Building2 className="h-4 w-4 shrink-0 text-muted" />
                  ) : (
                    <User className="h-4 w-4 shrink-0 text-muted" />
                  )}
                  {p.display_name}
                </span>
                <button type="button" className="text-muted hover:text-deep-burgundy" onClick={() => removeParty(p.contact_id)} aria-label="Remove">
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">No contacts added yet. Link existing contacts or create new ones above.</p>
        )}
      </Section>

      <Section title="Case team">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Label htmlFor="lead">Lead lawyer</Label>
            <Select id="lead" {...form.register('lead_lawyer_user_id')}>
              <option value="">Unassigned</option>
              {(teamQuery.data ?? []).map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="paralegal">Paralegal</Label>
            <Select id="paralegal" {...form.register('paralegal_user_id')}>
              <option value="">Unassigned</option>
              {(teamQuery.data ?? []).map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.label}
                </option>
              ))}
            </Select>
          </div>
        </div>
        {quickTeam.length ? (
          <div className="flex flex-wrap gap-2">
            {quickTeam.map((m) => (
              <Button
                key={m.user_id}
                type="button"
                variant="ghost"
                size="sm"
                className="text-xs"
                onClick={() => form.setValue('lead_lawyer_user_id', m.user_id)}
              >
                + {m.label}
              </Button>
            ))}
          </div>
        ) : null}
      </Section>

      <Section title="Matter type">
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              {
                value: 'litigation' as const,
                title: 'Litigation',
                desc: 'Court case, hearing, or judicial proceeding',
                icon: Gavel,
              },
              {
                value: 'non_litigation' as const,
                title: 'Non-litigation',
                desc: 'Corporate, transactional, or advisory work',
                icon: Scale,
              },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon
            const selected = matterCategory === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => form.setValue('matter_category', opt.value)}
                className={cn(
                  'rounded-xl border p-4 text-left transition-colors',
                  selected ? 'border-slate-teal bg-slate-teal/5 shadow-sm' : 'border-border hover:border-slate-teal/40',
                )}
              >
                <Icon className={cn('mb-2 h-5 w-5', selected ? 'text-slate-teal' : 'text-muted')} />
                <p className="font-semibold text-midnight-navy">{opt.title}</p>
                <p className="mt-1 text-xs text-muted">{opt.desc}</p>
              </button>
            )
          })}
        </div>
      </Section>

      {matterCategory === 'litigation' ? (
        <Section title="Court details">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="case-type">Case type</Label>
              <Select id="case-type" {...form.register('case_type')}>
                {CASE_TYPES.map((o) => (
                  <option key={o.value || 'empty'} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="court-type">Court type</Label>
              <Select id="court-type" {...form.register('court_type')}>
                {COURT_TYPES.map((o) => (
                  <option key={o.value || 'empty'} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="court-branch">Court branch</Label>
              <Input id="court-branch" placeholder="Branch 12" {...form.register('court_branch')} />
            </div>
            <div>
              <Label htmlFor="court-city">City / municipality</Label>
              <Input id="court-city" placeholder="Manila" {...form.register('court_city')} />
            </div>
            <div>
              <Label htmlFor="court-province">Province</Label>
              <Input id="court-province" placeholder="Metro Manila" {...form.register('court_province')} />
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="court-full">Court or tribunal (full)</Label>
              <Input
                id="court-full"
                placeholder="Regional Trial Court, Branch 12, Manila"
                {...form.register('court_name')}
              />
            </div>
          </div>
        </Section>
      ) : null}

      <Section title="Legal details">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Label htmlFor="practice-area">Practice area</Label>
            <Select id="practice-area" {...form.register('practice_area_id')}>
              <option value="">Select…</option>
              {(areasQuery.data ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="jurisdiction">Jurisdiction</Label>
            <Input id="jurisdiction" {...form.register('jurisdiction')} />
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Label className="mb-0">Our client&apos;s role in this case</Label>
            <span className="rounded-full bg-warm-ivory px-2 py-0.5 text-[10px] font-medium text-muted">
              AI auto-detects if left blank
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { value: 'unknown' as const, label: 'Not yet known' },
                { value: 'respondent' as const, label: 'Respondent / defendant' },
                { value: 'petitioner' as const, label: 'Petitioner / plaintiff' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => form.setValue('client_role', opt.value)}
                className={cn(
                  'rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                  clientRole === opt.value
                    ? 'border-slate-teal bg-slate-teal/10 text-slate-teal'
                    : 'border-border text-midnight-navy hover:border-slate-teal/40',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted">
            Determines which deadlines are generated — e.g. only respondents get an answer deadline; only petitioners get
            service deadlines.
          </p>
        </div>
      </Section>

      <Section title="Description">
        <Label htmlFor="description" className="sr-only">
          Description
        </Label>
        <textarea
          id="description"
          className="min-h-[96px] w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
          placeholder="Brief description of the case…"
          {...form.register('description')}
        />
      </Section>

      <div className="flex flex-wrap gap-2 border-t border-border pt-4">
        <Button type="submit" loading={form.formState.isSubmitting}>
          Create case
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  </>
  )
}