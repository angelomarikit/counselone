import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { NavLink, Navigate, useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useFirm } from '@/features/firms/firm-provider'
import { MatterActivityTab } from '@/pages/firm/matters/tabs/matter-activity-tab'
import { MatterNotesTab } from '@/pages/firm/matters/tabs/matter-notes-tab'
import { MatterOverviewTab } from '@/pages/firm/matters/tabs/matter-overview-tab'
import { MatterDocumentsTab } from '@/pages/firm/matters/tabs/matter-documents-tab'
import { MatterDeadlinesTab } from '@/pages/firm/matters/tabs/matter-deadlines-tab'
import { MatterPartiesTab } from '@/pages/firm/matters/tabs/matter-parties-tab'
import { MatterTasksTab } from '@/pages/firm/matters/tabs/matter-tasks-tab'
import { MatterFinancialsTab } from '@/pages/firm/matters/tabs/matter-financials-tab'
import { enrichMatterRowsWithClientCompany } from '@/features/matters/matter-options'
import { formatMatterLabel } from '@/lib/matter-label'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import type { Database } from '@/types/database'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'parties', label: 'Parties' },
  { id: 'documents', label: 'Documents' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'deadlines', label: 'Deadlines' },
  { id: 'notes', label: 'Notes' },
  { id: 'financials', label: 'Financials' },
  { id: 'activity', label: 'Activity' },
] as const

export type MatterRecord = Database['public']['Tables']['matters']['Row']

export function MatterWorkspaceLayout() {
  const { firmId, matterId, tab } = useParams<{ firmId: string; matterId: string; tab?: string }>()
  const { hasPermission } = useFirm()
  const base = `/app/${firmId}/matters/${matterId}`
  const activeTab = tab ?? 'overview'

  const matterQuery = useQuery({
    queryKey: ['matter', matterId],
    enabled: Boolean(matterId && hasPermission('matter.read')),
    queryFn: async () => {
      const { data, error } = await supabase.from('matters').select('*').eq('id', matterId!).single()
      if (error) throw error
      if (data.firm_id !== firmId) {
        throw new Error('Matter not in this workspace')
      }
      const row = data as MatterRecord
      const [enriched] = await enrichMatterRowsWithClientCompany(firmId!, [
        {
          id: row.id,
          reference_number: row.reference_number,
          title: row.title,
          client_contact_id: row.client_contact_id,
        },
      ])
      return { ...row, clientCompanyName: enriched?.clientCompanyName ?? '' }
    },
  })

  if (!hasPermission('matter.read')) {
    return <Alert variant="warning">You do not have permission to view matters.</Alert>
  }

  if (matterQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  if (matterQuery.error || !matterQuery.data) {
    const code = (matterQuery.error as { code?: string } | null)?.code
    const denied = code === 'PGRST116' || code === '42501' || matterQuery.error?.message?.includes('row-level')
    return (
      <Alert variant={denied ? 'warning' : 'error'} className="max-w-xl">
        {denied
          ? 'This matter does not exist or you do not have permission to view it.'
          : matterQuery.error?.message ?? 'Unable to load matter.'}
      </Alert>
    )
  }

  const matter = matterQuery.data
  const ctx = { matter, refetch: matterQuery.refetch }

  return (
    <>
      <PageHeader
        title={formatMatterLabel({
          reference_number: matter.reference_number,
          title: matter.title,
          clientCompanyName: (matter as MatterRecord & { clientCompanyName?: string }).clientCompanyName,
        })}
        description={
          matter.matter_category === 'litigation' && matter.docket_number
            ? `Docket ${matter.docket_number}`
            : undefined
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="capitalize">{matter.status.replaceAll('_', ' ')}</Badge>
            {matter.is_restricted ? <Badge className="border-warning/40 bg-warning/10">Restricted</Badge> : null}
          </div>
        }
      />

      <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-border pb-px" aria-label="Matter tabs">
        {TABS.map((t) => (
          <NavLink
            key={t.id}
            to={`${base}/${t.id}`}
            className={({ isActive }) =>
              cn(
                'shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'border-muted-gold text-midnight-navy'
                  : 'border-transparent text-muted hover:text-midnight-navy',
              )
            }
          >
            {t.label}
          </NavLink>
        ))}
      </nav>

      <MatterTabContent tab={activeTab} ctx={ctx} />
    </>
  )
}

function MatterTabContent({
  tab,
  ctx,
}: {
  tab: string
  ctx: { matter: MatterRecord; refetch: () => void }
}) {
  const [visited, setVisited] = useState(() => new Set<string>([tab]))

  useEffect(() => {
    setVisited((prev) => {
      if (prev.has(tab)) return prev
      const next = new Set(prev)
      next.add(tab)
      return next
    })
  }, [tab])

  if (!TABS.some((t) => t.id === tab)) {
    return <Navigate to={`/app/${ctx.matter.firm_id}/matters/${ctx.matter.id}/overview`} replace />
  }

  const panel = (id: string, content: React.ReactNode) => {
    if (!visited.has(id)) return null
    const active = tab === id
    return (
      <div key={id} className={active ? undefined : 'hidden'} aria-hidden={!active}>
        {content}
      </div>
    )
  }

  return (
    <>
      {panel('overview', <MatterOverviewTab {...ctx} />)}
      {panel('parties', <MatterPartiesTab {...ctx} />)}
      {panel('documents', <MatterDocumentsTab matter={ctx.matter} />)}
      {panel('tasks', <MatterTasksTab matter={ctx.matter} />)}
      {panel('deadlines', <MatterDeadlinesTab matter={ctx.matter} />)}
      {panel('financials', <MatterFinancialsTab matter={ctx.matter} />)}
      {panel('notes', <MatterNotesTab {...ctx} />)}
      {panel('activity', <MatterActivityTab {...ctx} />)}
    </>
  )
}