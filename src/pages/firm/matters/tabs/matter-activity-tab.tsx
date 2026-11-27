import { useQuery } from '@tanstack/react-query'
import type { MatterRecord } from '@/features/matters/matter-workspace-layout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/layout/empty-state'
import { Alert } from '@/components/ui/alert'
import { useFirm } from '@/features/firms/firm-provider'
import { supabase } from '@/lib/supabase'
import { formatDateTime } from '@/lib/utils'

export function MatterActivityTab({ matter }: { matter: MatterRecord }) {
  const { hasPermission } = useFirm()

  const query = useQuery({
    queryKey: ['matter-activity', matter.id],
    enabled: hasPermission('audit.read'),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('audit_events')
        .select('*')
        .eq('firm_id', matter.firm_id)
        .eq('entity_type', 'matter')
        .eq('entity_id', matter.id)
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) throw error
      return data ?? []
    },
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>Activity</CardTitle>
      </CardHeader>
      <CardContent>
        {!hasPermission('audit.read') ? (
          <Alert variant="info">
            Activity on this matter requires the audit.read permission. Contact a firm administrator.
          </Alert>
        ) : !query.data?.length ? (
          <EmptyState title="No activity" description="Matter audit events will appear here." />
        ) : (
          <ul className="divide-y divide-border text-sm">
            {query.data.map((e) => (
              <li key={e.id} className="flex justify-between gap-4 py-3">
                <span className="font-medium text-midnight-navy">{e.action}</span>
                <span className="whitespace-nowrap text-muted">{formatDateTime(e.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}