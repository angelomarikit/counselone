import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, ClipboardList, Plus } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MatterSelect } from '@/components/ui/matter-select'
import { Select } from '@/components/ui/select'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { EmptyState } from '@/components/layout/empty-state'
import { SaveSuccessModal } from '@/components/ui/save-success-modal'
import { SAVE_SUCCESS, formatUserError } from '@/lib/user-messages'
import { useFirm } from '@/features/firms/firm-provider'
import { useFirmMemberOptions } from '@/features/tasks/use-firm-member-options'
import { enrichMatterRowsWithClientCompany, fetchMatterOptions } from '@/features/matters/matter-options'
import { formatMatterBrief } from '@/lib/matter-label'
import { supabase } from '@/lib/supabase'
import { cn, formatDateTime } from '@/lib/utils'

type TaskRow = {
  id: string
  title: string
  status: string
  priority: string
  due_at: string | null
  assignee_id: string | null
  matter_id: string
  matters?: { reference_number: string; title: string; clientCompanyName: string } | null
}

const STATUSES = ['todo', 'in_progress', 'blocked', 'done', 'cancelled'] as const
const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const

const STATUS_LABEL: Record<string, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  blocked: 'Blocked',
  done: 'Done',
  cancelled: 'Cancelled',
}

const PRIORITY_STYLE: Record<string, string> = {
  low: 'border-border bg-warm-ivory/80',
  normal: 'border-slate-teal/30 bg-slate-teal/10 text-slate-teal',
  high: 'border-warning/40 bg-warning/10 text-warning',
  urgent: 'border-error/40 bg-error/10 text-error',
}

function isOverdue(dueAt: string | null, status: string) {
  if (!dueAt || status === 'done' || status === 'cancelled') return false
  return new Date(dueAt) < new Date()
}

export function TaskPanel({
  firmId,
  matterId,
  title = 'Tasks',
  showMatterColumn = true,
}: {
  firmId: string
  matterId?: string
  title?: string
  showMatterColumn?: boolean
}) {
  const queryClient = useQueryClient()
  const { hasPermission } = useFirm()
  const members = useFirmMemberOptions(firmId)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<{ title: string; message: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState<'all' | 'mine' | 'overdue'>('all')
  const [form, setForm] = useState({
    title: '',
    description: '',
    priority: 'normal' as (typeof PRIORITIES)[number],
    assignee_id: '',
    due_at: '',
    matter_id: matterId ?? '',
  })

  const mattersQuery = useQuery({
    queryKey: ['task-matter-options', firmId],
    enabled: hasPermission('task.create') && !matterId && hasPermission('matter.read'),
    queryFn: () => fetchMatterOptions(firmId, 100),
  })

  const tasksQuery = useQuery({
    queryKey: ['tasks', firmId, matterId, filter],
    enabled: hasPermission('task.read'),
    queryFn: async () => {
      let q = supabase
        .from('tasks')
        .select('id, title, status, priority, due_at, assignee_id, matter_id')
        .eq('firm_id', firmId)
        .order('due_at', { ascending: true, nullsFirst: false })
      if (matterId) q = q.eq('matter_id', matterId)
      const { data, error: qErr } = await q
      if (qErr) throw qErr
      const raw = data ?? []
      const matterIds = [...new Set(raw.map((t) => t.matter_id))]
      const matterMap = new Map<string, { reference_number: string; title: string; clientCompanyName: string }>()
      if (matterIds.length) {
        const { data: matters } = await supabase
          .from('matters')
          .select('id, reference_number, title, client_contact_id')
          .in('id', matterIds)
        const enriched = await enrichMatterRowsWithClientCompany(firmId, (matters ?? []) as {
          id: string
          reference_number: string
          title: string
          client_contact_id: string | null
        }[])
        for (const m of enriched) {
          matterMap.set(m.id, {
            reference_number: m.reference_number,
            title: m.title,
            clientCompanyName: m.clientCompanyName,
          })
        }
      }
      let rows: TaskRow[] = raw.map((t) => ({
        ...t,
        matters: matterMap.get(t.matter_id) ?? null,
      }))
      const { data: auth } = await supabase.auth.getUser()
      const uid = auth.user?.id
      if (filter === 'mine' && uid) rows = rows.filter((t) => t.assignee_id === uid)
      if (filter === 'overdue') rows = rows.filter((t) => isOverdue(t.due_at, t.status))
      return rows
    },
  })

  const createTask = async () => {
    const targetMatter = matterId ?? form.matter_id
    if (!form.title.trim()) {
      setError('Task title is required.')
      return
    }
    if (!targetMatter) {
      setError('Select a matter for this task.')
      return
    }
    setBusy(true)
    setError(null)
    const dueAt = form.due_at ? new Date(form.due_at).toISOString() : null
    const { error: cErr } = await supabase.rpc('create_task', {
      p_firm_id: firmId,
      p_matter_id: targetMatter,
      p_title: form.title.trim(),
      p_description: form.description.trim() || null,
      p_priority: form.priority,
      p_assignee_id: form.assignee_id || null,
      p_due_at: dueAt,
    })
    setBusy(false)
    if (cErr) setError(formatUserError(cErr, 'Could not save this task. Please try again.'))
    else {
      setSuccess(SAVE_SUCCESS.taskCreated(form.title.trim()))
      setForm({
        title: '',
        description: '',
        priority: 'normal',
        assignee_id: '',
        due_at: '',
        matter_id: matterId ?? '',
      })
      await queryClient.invalidateQueries({ queryKey: ['tasks', firmId] })
    }
  }

  const setStatus = async (taskId: string, status: (typeof STATUSES)[number]) => {
    setError(null)
    const { error: uErr } = await supabase.rpc('update_task_status', {
      p_firm_id: firmId,
      p_task_id: taskId,
      p_status: status,
    })
    if (uErr) setError(formatUserError(uErr, 'Could not update this task.'))
    else {
      setSuccess({ title: 'Task updated', message: 'The task status was saved.' })
      await queryClient.invalidateQueries({ queryKey: ['tasks', firmId] })
    }
  }

  if (!hasPermission('task.read')) {
    return <Alert variant="warning">You do not have permission to view tasks.</Alert>
  }

  const rows = tasksQuery.data ?? []

  return (
    <div className="panel-shell">
      <SaveSuccessModal
        open={Boolean(success)}
        title={success?.title ?? ''}
        message={success?.message}
        onClose={() => setSuccess(null)}
      />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-slate-teal" />
          <h2 className="text-lg font-semibold tracking-tight text-midnight-navy">{title}</h2>
        </div>
        <SegmentedControl
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'mine', label: 'My tasks' },
            { value: 'overdue', label: 'Overdue' },
          ]}
        />
      </div>

      {error ? <Alert variant="error">{error}</Alert> : null}
      {tasksQuery.error ? (
        <Alert variant="error">{formatUserError(tasksQuery.error, 'Could not load tasks. Refresh the page and try again.')}</Alert>
      ) : null}

      <div
        className={cn(
          'grid gap-6 lg:items-start',
          hasPermission('task.create') ? 'lg:grid-cols-[minmax(300px,380px)_1fr]' : 'lg:grid-cols-1',
        )}
      >
        {hasPermission('task.create') ? (
          <Card className="lg:sticky lg:top-24">
            <CardHeader className="border-b border-border/60 pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-midnight-navy/10 text-midnight-navy">
                  <Plus className="h-4 w-4" />
                </span>
                New task
              </CardTitle>
              <p className="mt-1 text-xs text-muted">Linked to a matter with priority and optional assignee.</p>
            </CardHeader>
            <CardContent className="space-y-4 pt-5">
              {!matterId ? (
                <div>
                  <Label>Matter</Label>
                  <MatterSelect
                    matters={mattersQuery.data ?? []}
                    value={form.matter_id}
                    onChange={(matterId) => setForm((s) => ({ ...s, matter_id: matterId }))}
                  />
                </div>
              ) : null}
              <div>
                <Label>Title</Label>
                <Input
                  placeholder="e.g. Prepare witness statement"
                  value={form.title}
                  onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
                <div>
                  <Label>Priority</Label>
                  <Select
                    value={form.priority}
                    onChange={(e) =>
                      setForm((s) => ({ ...s, priority: e.target.value as (typeof PRIORITIES)[number] }))
                    }
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p.charAt(0).toUpperCase() + p.slice(1)}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label>Due</Label>
                  <Input
                    type="datetime-local"
                    value={form.due_at}
                    onChange={(e) => setForm((s) => ({ ...s, due_at: e.target.value }))}
                  />
                </div>
              </div>
              {hasPermission('task.assign') ? (
                <div>
                  <Label>Assignee</Label>
                  <Select
                    value={form.assignee_id}
                    onChange={(e) => setForm((s) => ({ ...s, assignee_id: e.target.value }))}
                  >
                    <option value="">Unassigned</option>
                    {(members.data ?? []).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </Select>
                </div>
              ) : null}
              <Button type="button" className="w-full" loading={busy} onClick={() => void createTask()}>
                <Plus className="h-4 w-4" /> Create task
              </Button>
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader className="border-b border-border/60 pb-4">
            <CardTitle className="text-base">Task list</CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            {tasksQuery.isLoading ? (
              <div className="space-y-3">
                {[1, 2, 4].map((i) => (
                  <div key={i} className="h-14 animate-pulse rounded-lg bg-warm-ivory" />
                ))}
              </div>
            ) : !rows.length ? (
              <EmptyState
                icon={CheckCircle2}
                title="No tasks yet"
                description="Create a task with matter, due date, and status — filters above refine this list."
              />
            ) : (
              <ul className="space-y-2">
                {rows.map((t) => (
                  <li
                    key={t.id}
                    className="list-row-hover flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border/70 bg-surface px-4 py-3 shadow-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-midnight-navy">{t.title}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {showMatterColumn && t.matters ? (
                          <span className="text-slate-teal">{formatMatterBrief(t.matters)}</span>
                        ) : null}
                        {showMatterColumn && t.matters ? ' · ' : ''}
                        {t.due_at ? formatDateTime(t.due_at) : 'No due date'}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <Badge className={cn('capitalize', PRIORITY_STYLE[t.priority])}>{t.priority}</Badge>
                        {isOverdue(t.due_at, t.status) ? (
                          <Badge className="border-error/40 bg-error/10 text-error">Overdue</Badge>
                        ) : null}
                        {t.status === 'done' ? (
                          <Badge className="border-success/40 bg-success/10 text-success">Complete</Badge>
                        ) : null}
                      </div>
                    </div>
                    {hasPermission('task.edit') ? (
                      <Select
                        className="h-9 min-w-[8.5rem] text-xs capitalize"
                        value={t.status}
                        onChange={(e) => void setStatus(t.id, e.target.value as (typeof STATUSES)[number])}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {STATUS_LABEL[s]}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <span className="text-xs text-muted">{STATUS_LABEL[t.status] ?? t.status}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
      <p className="text-center text-xs text-muted sm:text-left">
        Notifications and workflow templates are deferred — overdue is based on due date in your workspace timezone.
      </p>
    </div>
  )
}