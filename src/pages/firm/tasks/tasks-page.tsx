import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { TaskPanel } from '@/features/tasks/task-panel'

export function TasksPage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null

  return (
    <>
      <PageHeader
        title="Tasks & Workflow"
        description="Matter-linked tasks with assignment, priority, status and overdue filtering."
      />
      <TaskPanel firmId={firmId} title="Workflow queue" />
    </>
  )
}