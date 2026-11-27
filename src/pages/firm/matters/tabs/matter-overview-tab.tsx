import type { MatterRecord } from '@/features/matters/matter-workspace-layout'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import type { MatterStatus } from '@/types/database'

type OverviewFormValues = {
  title: string
  description: string
  status: MatterStatus
  court_name: string
  docket_number: string
  jurisdiction: string
}
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert } from '@/components/ui/alert'
import { SaveSuccessModal } from '@/components/ui/save-success-modal'
import { SAVE_SUCCESS, formatUserError } from '@/lib/user-messages'
import { useFirm } from '@/features/firms/firm-provider'
import { supabase } from '@/lib/supabase'

export function MatterOverviewTab({
  matter,
  refetch,
}: {
  matter: MatterRecord
  refetch: () => void
}) {
  const { hasPermission } = useFirm()
  const canEdit = hasPermission('matter.edit')
  const [success, setSuccess] = useState<{ title: string; message: string } | null>(null)

  const form = useForm<OverviewFormValues>({
    defaultValues: {
      title: matter.title,
      description: matter.description ?? '',
      status: matter.status as MatterStatus,
      court_name: matter.court_name ?? '',
      docket_number: matter.docket_number ?? '',
      jurisdiction: matter.jurisdiction ?? '',
    },
  })

  useEffect(() => {
    form.reset({
      title: matter.title,
      description: matter.description ?? '',
      status: matter.status as MatterStatus,
      court_name: matter.court_name ?? '',
      docket_number: matter.docket_number ?? '',
      jurisdiction: matter.jurisdiction ?? '',
    })
  }, [matter, form])

  const onSave = form.handleSubmit(async (values) => {
    const prevStatus = matter.status
    const { error } = await supabase
      .from('matters')
      .update({
        title: values.title.trim(),
        description: values.description.trim() || null,
        status: values.status,
        court_name: values.court_name.trim() || null,
        docket_number: values.docket_number.trim() || null,
        jurisdiction: values.jurisdiction.trim() || null,
      })
      .eq('id', matter.id)
    if (error) {
      form.setError('root', { message: formatUserError(error, 'Could not save changes to this case.') })
      return
    }
    if (prevStatus !== values.status) {
      await supabase.from('matter_status_history').insert({
        firm_id: matter.firm_id as string,
        matter_id: matter.id,
        from_status: prevStatus as MatterStatus,
        to_status: values.status,
        changed_by: (await supabase.auth.getUser()).data.user?.id,
      })
    }
    await supabase.rpc('log_audit_event', {
      p_firm_id: matter.firm_id,
      p_action: 'matter.updated',
      p_entity_type: 'matter',
      p_entity_id: matter.id,
    })
    setSuccess(SAVE_SUCCESS.matterUpdated)
    void refetch()
  })

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <SaveSuccessModal
        open={Boolean(success)}
        title={success?.title ?? ''}
        message={success?.message}
        onClose={() => setSuccess(null)}
      />
      <Card>
        <CardHeader>
          <CardTitle>Summary</CardTitle>
        </CardHeader>
        <CardContent>
          {!canEdit ? (
            <dl className="space-y-2 text-sm">
              <Item label="Title" value={matter.title as string} />
              <Item label="Status" value={(matter.status as string).replaceAll('_', ' ')} />
              <Item label="Docket" value={(matter.docket_number as string) ?? '—'} />
            </dl>
          ) : (
            <form className="space-y-4" onSubmit={onSave}>
              {form.formState.errors.root ? (
                <Alert variant="error">{form.formState.errors.root.message}</Alert>
              ) : null}
              <div>
                <Label htmlFor="title">Title</Label>
                <Input id="title" {...form.register('title')} />
              </div>
              <div>
                <Label htmlFor="description">Description</Label>
                <textarea
                  id="description"
                  className="min-h-[80px] w-full rounded-md border border-border px-3 py-2 text-sm"
                  {...form.register('description')}
                />
              </div>
              <div>
                <Label htmlFor="status">Status</Label>
                <select id="status" className="h-10 w-full rounded-md border border-border px-3 text-sm" {...form.register('status')}>
                  {['draft', 'active', 'on_hold', 'closed', 'archived'].map((s) => (
                    <option key={s} value={s}>
                      {s.replaceAll('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="court_name">Court</Label>
                  <Input id="court_name" {...form.register('court_name')} />
                </div>
                <div>
                  <Label htmlFor="docket_number">Docket</Label>
                  <Input id="docket_number" {...form.register('docket_number')} />
                </div>
              </div>
              <div>
                <Label htmlFor="jurisdiction">Jurisdiction</Label>
                <Input id="jurisdiction" {...form.register('jurisdiction')} />
              </div>
              <Button type="submit" loading={form.formState.isSubmitting}>
                Save changes
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Coming in later phases</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted">
          Documents, tasks, deadlines and financials connect to this matter in Phases 3–5.
        </CardContent>
      </Card>
    </div>
  )
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-border/60 py-1">
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium text-midnight-navy">{value}</dd>
    </div>
  )
}