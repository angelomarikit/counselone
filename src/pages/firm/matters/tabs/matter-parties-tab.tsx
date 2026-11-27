import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { MatterRecord } from '@/features/matters/matter-workspace-layout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Alert } from '@/components/ui/alert'
import { useFirm } from '@/features/firms/firm-provider'
import { supabase } from '@/lib/supabase'

export function MatterPartiesTab({ matter }: { matter: MatterRecord }) {
  const { hasPermission } = useFirm()
  const queryClient = useQueryClient()
  const [contactId, setContactId] = useState('')
  const [role, setRole] = useState('client')
  const [error, setError] = useState<string | null>(null)

  const partiesQuery = useQuery({
    queryKey: ['matter-parties', matter.id],
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('matter_parties')
        .select('*, contacts(display_name, email)')
        .eq('matter_id', matter.id)
      if (qErr) throw qErr
      return data ?? []
    },
  })

  const contactsQuery = useQuery({
    queryKey: ['contacts-options', matter.firm_id],
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('contacts')
        .select('id, display_name')
        .eq('firm_id', matter.firm_id)
        .is('archived_at', null)
        .order('display_name')
      if (qErr) throw qErr
      return data ?? []
    },
  })

  const addParty = async () => {
    if (!contactId) return
    setError(null)
    const { error: insErr } = await supabase.from('matter_parties').insert({
      firm_id: matter.firm_id,
      matter_id: matter.id,
      contact_id: contactId,
      party_role: role as 'client',
    })
    if (insErr) setError(insErr.message)
    else {
      setContactId('')
      await queryClient.invalidateQueries({ queryKey: ['matter-parties', matter.id] })
    }
  }

  const canEdit = hasPermission('matter.edit')

  return (
    <Card>
      <CardHeader>
        <CardTitle>Parties</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {!canEdit ? (
          <Alert variant="info">You have read-only access to matter parties.</Alert>
        ) : null}
        {error ? <Alert variant="error">{error}</Alert> : null}
        {canEdit ? (
          <div className="grid gap-3 rounded-lg border border-border bg-warm-ivory/40 p-4 sm:grid-cols-[1fr_auto_auto] sm:items-end">
            <div>
              <Label>Contact</Label>
              <select
                className="h-10 w-full rounded-md border border-border bg-surface px-3 text-sm"
                value={contactId}
                onChange={(e) => setContactId(e.target.value)}
              >
                <option value="">Select contact…</option>
                {(contactsQuery.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.display_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>Role</Label>
              <select
                className="h-10 w-full rounded-md border border-border bg-surface px-3 text-sm"
                value={role}
                onChange={(e) => setRole(e.target.value)}
              >
                <option value="client">Client</option>
                <option value="opposing_party">Opposing party</option>
                <option value="opposing_counsel">Opposing counsel</option>
                <option value="witness">Witness</option>
                <option value="related_party">Related party</option>
                <option value="other">Other</option>
              </select>
            </div>
            <Button type="button" onClick={() => void addParty()}>
              Add party
            </Button>
          </div>
        ) : null}
        {partiesQuery.isLoading ? (
          <p className="text-sm text-muted">Loading parties…</p>
        ) : partiesQuery.error ? (
          <Alert variant="error">{partiesQuery.error.message}</Alert>
        ) : !(partiesQuery.data ?? []).length ? (
          <p className="text-sm text-muted">No parties linked yet.</p>
        ) : (
        <ul className="divide-y divide-border">
          {(partiesQuery.data ?? []).map((p) => {
            const contact = p.contacts as { display_name?: string; email?: string } | null
            return (
              <li key={p.id} className="flex justify-between py-3 text-sm">
                <div>
                  <p className="font-medium text-midnight-navy">{contact?.display_name ?? '—'}</p>
                  <p className="text-muted">{contact?.email}</p>
                </div>
                <span className="capitalize text-muted">{String(p.party_role).replaceAll('_', ' ')}</span>
              </li>
            )
          })}
        </ul>
        )}
      </CardContent>
    </Card>
  )
}