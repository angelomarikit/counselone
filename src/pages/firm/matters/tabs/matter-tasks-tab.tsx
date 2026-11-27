import type { MatterRecord } from '@/features/matters/matter-workspace-layout'
import { TaskPanel } from '@/features/tasks/task-panel'

export function MatterTasksTab({ matter }: { matter: MatterRecord }) {
  return (
    <TaskPanel
      firmId={matter.firm_id}
      matterId={matter.id}
      title="Matter tasks"
      showMatterColumn={false}
    />
  )
}