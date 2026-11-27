import { useQuery } from '@tanstack/react-query'
import { PageHeader } from '@/components/layout/page-header'
import { Alert } from '@/components/ui/alert'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/layout/empty-state'
import { useFirm } from '@/features/firms/firm-provider'
import { supabase } from '@/lib/supabase'
import { formatDateTime } from '@/lib/utils'

export function AuditPage() {
  const { firmId, hasPermission } = useFirm()

  const query = useQuery({
    queryKey: ['audit', firmId],
    enabled: Boolean(firmId && hasPermission('audit.read')),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('audit_events')
        .select('*')
        .eq('firm_id', firmId!)
        .order('created_at', { ascending: false })
        .limit(100)
      if (error) throw error
      return data ?? []
    },
  })

  if (!hasPermission('audit.read')) {
    return <Alert variant="warning">You do not have permission to view audit history.</Alert>
  }

  return (
    <>
      <PageHeader
        title="Audit History"
        description="Append-only record of security-sensitive and administrative actions (Phase 1 baseline)."
      />

      <Card>
        <CardContent className="py-4">
          {query.isLoading ? (
            <p className="text-sm text-muted">Loading events…</p>
          ) : query.error ? (
            <Alert variant="error">{query.error.message}</Alert>
          ) : !query.data?.length ? (
            <EmptyState title="No audit events" description="Actions will appear here as they occur." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-muted">
                    <th className="py-2 pr-4 font-medium">When</th>
                    <th className="py-2 pr-4 font-medium">Action</th>
                    <th className="py-2 pr-4 font-medium">Entity</th>
                    <th className="py-2 font-medium">Entity ID</th>
                  </tr>
                </thead>
                <tbody>
                  {query.data.map((event) => (
                    <tr key={event.id} className="border-b border-border/70">
                      <td className="py-3 pr-4 whitespace-nowrap">{formatDateTime(event.created_at)}</td>
                      <td className="py-3 pr-4">{event.action}</td>
                      <td className="py-3 pr-4">{event.entity_type}</td>
                      <td className="py-3 font-mono text-xs">{event.entity_id ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  )
}