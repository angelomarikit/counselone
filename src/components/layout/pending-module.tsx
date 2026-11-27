import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { PageHeader } from '@/components/layout/page-header'

export function PendingModulePage({
  title,
  description,
  phase,
}: {
  title: string
  description: string
  phase: number
}) {
  return (
  <>
    <PageHeader title={title} description={description} />
    <Card>
      <CardContent className="py-10">
        <div className="flex flex-col items-start gap-3">
          <Badge className="border-muted-gold/40 bg-muted-gold/10">Scheduled — Phase {phase}</Badge>
          <p className="text-sm text-muted">
            This module is not available in Phase {phase} yet. The tab is visible for planning; full
            functionality ships when that phase is approved and implemented.
          </p>
        </div>
      </CardContent>
    </Card>
  </>
  )
}