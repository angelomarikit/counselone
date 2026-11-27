import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { MatterRecord } from '@/features/matters/matter-workspace-layout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Alert } from '@/components/ui/alert'
import { supabase } from '@/lib/supabase'
import { formatDateTime } from '@/lib/utils'

export function MatterNotesTab({ matter }: { matter: MatterRecord }) {
  const queryClient = useQueryClient()
  const [body, setBody] = useState('')
  const [error, setError] = useState<string | null>(null)

  const notesQuery = useQuery({
    queryKey: ['matter-notes', matter.id],
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('matter_notes')
        .select('*')
        .eq('matter_id', matter.id)
        .order('created_at', { ascending: false })
      if (qErr) throw qErr
      return data ?? []
    },
  })

  const addNote = async () => {
    if (!body.trim()) return
    setError(null)
    const { data: user } = await supabase.auth.getUser()
    const authorId = user.user?.id
    if (!authorId) {
      setError('You must be signed in to add notes.')
      return
    }
    const { error: insErr } = await supabase.from('matter_notes').insert({
      firm_id: matter.firm_id,
      matter_id: matter.id,
      author_id: authorId,
      body: body.trim(),
      visibility: 'team',
    })
    if (insErr) setError(insErr.message)
    else {
      setBody('')
      await queryClient.invalidateQueries({ queryKey: ['matter-notes', matter.id] })
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notes</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? <Alert variant="error">{error}</Alert> : null}
        <div>
          <Label htmlFor="note">New note</Label>
          <textarea
            id="note"
            className="mt-1 min-h-[88px] w-full rounded-md border border-border px-3 py-2 text-sm"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <Button type="button" className="mt-2" onClick={() => void addNote()}>
            Add note
          </Button>
        </div>
        <ul className="space-y-3">
          {(notesQuery.data ?? []).map((n) => (
            <li key={n.id} className="rounded-md border border-border bg-warm-ivory/40 p-3 text-sm">
              <p className="text-midnight-navy">{n.body}</p>
              <p className="mt-1 text-xs text-muted">{formatDateTime(n.created_at)}</p>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}