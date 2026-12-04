import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Building2, User, UserPlus, X } from 'lucide-react'
import {
  MatterCaseDetailsFields,
  MatterBillingCurrencyField,
  MatterFormSection,
  MatterInformationFields,
  MatterTypePicker,
} from '@/features/matters/matter-form-sections'
import { litigationPayloadFromForm } from '@/features/matters/matter-litigation'
import type { MatterCategory } from '@/types/database'
import { Alert } from '@/components/ui/alert'
import { SaveSuccessModal } from '@/components/ui/save-success-modal'
import { SAVE_SUCCESS, formatUserError } from '@/lib/user-messages'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { matterFormSchema, type MatterFormValues } from '@/lib/validations/matter'
import { supabase } from '@/lib/supabase'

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

export function MatterCreateForm({
  firmId,
  onCreated,
  onCancel,
}: {
  firmId: string
  onCreated: (matterId: string) => void
  onCancel: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<{ title: string; message: string; matterId: string } | null>(null)
  const canCreateContact = Boolean(firmId)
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
      case_title: '',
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
      billing_currency: '',
    },
  })

  const matterCategory = form.watch('matter_category')
  const watchedClientId = form.watch('client_contact_id')
  const primaryClientContactId = useMemo(() => {
    const fromParty = parties.find((p) => p.party_role === 'client')?.contact_id
    return fromParty || watchedClientId || ''
  }, [parties, watchedClientId])

  useEffect(() => {
    if (!primaryClientContactId) return
    let cancelled = false
    void (async () => {
      const { data } = await supabase
        .from('contacts')
        .select('billing_currency')
        .eq('id', primaryClientContactId)
        .maybeSingle()
      if (cancelled || !data?.billing_currency) return
      if (data.billing_currency === 'USD' || data.billing_currency === 'PHP') {
        form.setValue('billing_currency', data.billing_currency)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [primaryClientContactId, form])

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
      setError(formatUserError(refErr, 'Could not create this matter. Please try again.'))
      return
    }
    const reference_number = refData as string
    const { data: user } = await supabase.auth.getUser()
    const primaryClient =
      parties.find((p) => p.party_role === 'client')?.contact_id || values.client_contact_id || null
    const leadId = values.lead_lawyer_user_id || null
    const litigation = litigationPayloadFromForm(values.matter_category, values)

    const { error: insErr } = await supabase.from('matters').insert({
      firm_id: firmId,
      reference_number,
      title: values.title.trim(),
      description: values.description?.trim() || null,
      status: values.status,
      matter_category: values.matter_category,
      client_contact_id: primaryClient,
      responsible_user_id: leadId,
      ...litigation,
      is_restricted: values.is_restricted,
      billing_currency:
        values.billing_currency === 'USD' || values.billing_currency === 'PHP' ? values.billing_currency : null,
      created_by: user.user?.id ?? null,
    })

    if (insErr) {
      setError(formatUserError(insErr, 'Could not create this matter. Check required fields and try again.'))
      return
    }

    const { data: inserted, error: fetchErr } = await supabase
      .from('matters')
      .select('id')
      .eq('firm_id', firmId)
      .eq('reference_number', reference_number)
      .single()

    if (fetchErr || !inserted) {
      setError(formatUserError(fetchErr, 'Matter was saved but could not be opened. Refresh the matters list.'))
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

    const saved = SAVE_SUCCESS.matterCreated(values.title.trim())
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

      <MatterFormSection title="Matter type">
        <MatterTypePicker
          value={matterCategory}
          onChange={(v: MatterCategory) => form.setValue('matter_category', v)}
        />
      </MatterFormSection>

      <MatterFormSection title="Matter information">
        <MatterInformationFields
          register={form.register}
          errors={form.formState.errors}
          matterNumberHint="Assigned automatically when you save (unique within your firm)."
        />
        <div className="mt-4">
          <Label htmlFor="description">Description</Label>
          <textarea
            id="description"
            className="mt-1 min-h-[96px] w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
            placeholder="Brief description of the matter…"
            {...form.register('description')}
          />
        </div>
        <div className="mt-4 max-w-xs">
          <MatterBillingCurrencyField register={form.register} />
        </div>
      </MatterFormSection>

      <MatterFormSection title="Contacts">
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
      </MatterFormSection>

      <MatterFormSection title="Matter team">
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
      </MatterFormSection>

      {matterCategory === 'litigation' ? (
        <MatterFormSection title="Case details">
          <MatterCaseDetailsFields
            register={form.register}
            errors={form.formState.errors}
            watch={form.watch}
            setValue={form.setValue}
          />
        </MatterFormSection>
      ) : null}

      <div className="flex flex-wrap gap-2 border-t border-border pt-4">
        <Button type="submit" loading={form.formState.isSubmitting}>
          Create matter
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  </>
  )
}