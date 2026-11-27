import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Plus } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { EmptyState } from '@/components/layout/empty-state'
import { Alert } from '@/components/ui/alert'
import { SaveSuccessModal } from '@/components/ui/save-success-modal'
import { SAVE_SUCCESS, formatUserError } from '@/lib/user-messages'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { useFirm } from '@/features/firms/firm-provider'
import { leadFormSchema, type LeadFormValues } from '@/lib/validations/lead'
import { supabase } from '@/lib/supabase'

type LeadRow = {
  id: string
  title: string
  status: string
  primary_contact_name: string | null
  source: string | null
  created_at: string
}

export function IntakePage() {
  const { firmId } = useParams<{ firmId: string }>()
  const { hasPermission } = useFirm()
  const queryClient = useQueryClient()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<{ title: string; message: string } | null>(null)
  const [rationale, setRationale] = useState('')

  const leadsQuery = useQuery({
    queryKey: ['leads', firmId],
    enabled: Boolean(firmId && hasPermission('intake.read')),
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('leads')
        .select('id, title, status, primary_contact_name, source, created_at')
        .eq('firm_id', firmId!)
        .order('created_at', { ascending: false })
      if (qErr) throw qErr
      return (data ?? []) as LeadRow[]
    },
  })

  const detailQuery = useQuery({
    queryKey: ['lead-detail', selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => {
      const { data: lead, error: lErr } = await supabase.from('leads').select('*').eq('id', selectedId!).single()
      if (lErr) throw lErr
      const { data: check } = await supabase.from('conflict_checks').select('*').eq('lead_id', selectedId!).maybeSingle()
      let matches: unknown[] = []
      if (check?.id) {
        const { data: m } = await supabase.from('conflict_matches').select('*').eq('conflict_check_id', check.id)
        matches = m ?? []
      }
      return { lead, check, matches }
    },
  })

  const form = useForm<LeadFormValues>({
    resolver: zodResolver(leadFormSchema),
    defaultValues: {
      title: '',
      primary_contact_name: '',
    },
  })

  const onCreate = form.handleSubmit(async (values) => {
    if (!firmId) return
    setError(null)
    const { data: user } = await supabase.auth.getUser()
    const { error: insErr } = await supabase.from('leads').insert({
      firm_id: firmId,
      title: values.title.trim(),
      source: values.source?.trim() || null,
      description: values.description?.trim() || null,
      primary_contact_name: values.primary_contact_name.trim(),
      primary_contact_email: values.primary_contact_email?.trim() || null,
      primary_contact_phone: values.primary_contact_phone?.trim() || null,
      owner_user_id: user.user?.id,
      created_by: user.user?.id,
    })
    if (insErr) {
      setError(formatUserError(insErr, 'Could not save this inquiry. Please try again.'))
      return
    }
    setShowCreate(false)
    setSuccess(SAVE_SUCCESS.inquirySaved(values.title.trim()))
    form.reset()
    await queryClient.invalidateQueries({ queryKey: ['leads', firmId] })
  })

  const runConflict = async () => {
    if (!selectedId) return
    setError(null)
    const { error: rpcErr } = await supabase.rpc('run_lead_conflict_check', { p_lead_id: selectedId })
    if (rpcErr) setError(formatUserError(rpcErr, 'Could not run the conflict check. Please try again.'))
    else setSuccess({ title: 'Conflict check complete', message: 'Review the results below and record your decision.' })
    await queryClient.invalidateQueries({ queryKey: ['lead-detail', selectedId] })
    await queryClient.invalidateQueries({ queryKey: ['leads', firmId] })
  }

  const recordDecision = async (decision: 'cleared' | 'declined') => {
    if (!selectedId || !rationale.trim()) {
      setError('Rationale is required for conflict decisions.')
      return
    }
    const { error: rpcErr } = await supabase.rpc('record_conflict_decision', {
      p_lead_id: selectedId,
      p_decision: decision,
      p_rationale: rationale.trim(),
    })
    if (rpcErr) setError(formatUserError(rpcErr, 'Could not save your conflict decision. Please try again.'))
    else setSuccess(SAVE_SUCCESS.conflictRecorded)
    await queryClient.invalidateQueries({ queryKey: ['lead-detail', selectedId] })
    await queryClient.invalidateQueries({ queryKey: ['leads', firmId] })
  }

  const convertLead = async () => {
    if (!selectedId || !firmId) return
    const { data, error: rpcErr } = await supabase.rpc('convert_lead_to_matter', { p_lead_id: selectedId })
    if (rpcErr) {
      setError(formatUserError(rpcErr, 'Could not convert this inquiry to a matter. Check conflict status and try again.'))
      return
    }
    const matterId = (data as { matter_id?: string } | null)?.matter_id
    if (matterId) {
      window.location.href = `/app/${firmId}/matters/${matterId}/overview`
    }
  }

  if (!hasPermission('intake.read')) {
    return <Alert variant="warning">You do not have permission to view client intake.</Alert>
  }

  const selected = detailQuery.data?.lead

  return (
    <>
      <SaveSuccessModal
        open={Boolean(success)}
        title={success?.title ?? ''}
        message={success?.message}
        onClose={() => setSuccess(null)}
      />
      <PageHeader
        title="Client Intake"
        description="Inquiries, conflict review and conversion to matters."
        actions={
          hasPermission('intake.create') ? (
            <Button type="button" onClick={() => setShowCreate((v) => !v)}>
              <Plus className="h-4 w-4" /> New inquiry
            </Button>
          ) : null
        }
      />

      {error ? <Alert variant="error" className="mb-4">{error}</Alert> : null}

      {showCreate ? (
        <Card className="mb-6">
          <CardContent className="pt-6">
            <form className="grid gap-4 md:grid-cols-2" onSubmit={onCreate}>
              <div className="md:col-span-2">
                <Label>Inquiry title</Label>
                <Input className="h-11" {...form.register('title')} />
              </div>
              <div>
                <Label>Contact name</Label>
                <Input {...form.register('primary_contact_name')} />
              </div>
              <div>
                <Label>Contact email</Label>
                <Input type="email" {...form.register('primary_contact_email')} />
              </div>
              <div className="md:col-span-2">
                <Label>Description</Label>
                <textarea className="w-full rounded-md border border-border px-3 py-2 text-sm" {...form.register('description')} />
              </div>
              <IntakeFormActions onCancel={() => setShowCreate(false)} loading={form.formState.isSubmitting} />
            </form>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Inquiries</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {!leadsQuery.data?.length ? (
              <div className="p-6">
                <EmptyState title="No inquiries" description="Register a new client inquiry." />
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {leadsQuery.data.map((lead) => (
                  <li key={lead.id}>
                    <button
                      type="button"
                      className={`flex w-full flex-col items-start gap-1 px-5 py-4 text-left hover:bg-warm-ivory/60 ${selectedId === lead.id ? 'bg-warm-ivory' : ''}`}
                      onClick={() => setSelectedId(lead.id)}
                    >
                      <span className="font-medium text-midnight-navy">{lead.title}</span>
                      <span className="text-xs text-muted">{lead.primary_contact_name}</span>
                      <Badge className="mt-1 capitalize">{lead.status.replaceAll('_', ' ')}</Badge>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Conflict review</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {!selectedId || !selected ? (
              <p className="text-sm text-muted">Select an inquiry to run conflict checks and record a decision.</p>
            ) : (
              <>
                <div>
                  <p className="font-medium text-midnight-navy">{selected.title as string}</p>
                  <p className="text-sm text-muted capitalize">Status: {String(selected.status).replaceAll('_', ' ')}</p>
                </div>
                {hasPermission('conflict.review') ? (
                  <Button type="button" variant="secondary" onClick={() => void runConflict()}>
                    Run conflict check
                  </Button>
                ) : null}
                <ul className="space-y-2 text-sm">
                  {(
                    (detailQuery.data?.matches ?? []) as {
                      match_type?: string
                      matched_name?: string
                      is_restricted_hint?: boolean
                    }[]
                  ).map(
                    (m, i) => (
                      <li key={i} className="rounded-md border border-border px-3 py-2">
                        <span className="font-medium">{m.match_type}</span>: {m.matched_name}
                        {m.is_restricted_hint ? (
                          <span className="text-muted"> (restricted matter — details hidden)</span>
                        ) : null}
                      </li>
                    ),
                  )}
                </ul>
                {hasPermission('conflict.review') && selected.status === 'conflict_review' ? (
                  <div className="space-y-2 border-t border-border pt-4">
                    <Label>Reviewer rationale</Label>
                    <textarea
                      className="w-full rounded-md border border-border px-3 py-2 text-sm"
                      value={rationale}
                      onChange={(e) => setRationale(e.target.value)}
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" onClick={() => void recordDecision('cleared')}>
                        Clear conflicts
                      </Button>
                      <Button type="button" variant="danger" onClick={() => void recordDecision('declined')}>
                        Decline intake
                      </Button>
                    </div>
                  </div>
                ) : null}
                {hasPermission('lead.convert') && selected.status === 'cleared' ? (
                  <Button type="button" className="w-full" onClick={() => void convertLead()}>
                    Convert to matter
                  </Button>
                ) : null}
                {selected.status === 'converted' ? (
                  <Alert variant="info">This inquiry has been converted.</Alert>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  )
}

function IntakeFormActions({ onCancel, loading }: { onCancel: () => void; loading: boolean }) {
  return (
    <div className="flex gap-2 md:col-span-2">
      <Button type="submit" loading={loading}>
        Save inquiry
      </Button>
      <Button type="button" variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  )
}