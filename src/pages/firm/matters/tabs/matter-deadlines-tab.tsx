import type { MatterRecord } from '@/features/matters/matter-workspace-layout'
import { DeadlinePanel } from '@/features/calendar/deadline-panel'

export function MatterDeadlinesTab({ matter }: { matter: MatterRecord }) {
  return (
    <DeadlinePanel
      firmId={matter.firm_id}
      matterId={matter.id}
      title="Matter deadlines"
      showMatterColumn={false}
    />
  )
}