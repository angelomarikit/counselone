import { useParams } from 'react-router-dom'
import { LegalCalendarPanel } from '@/features/calendar/legal-calendar-panel'

export function CalendarPage() {
  const { firmId } = useParams<{ firmId: string }>()
  if (!firmId) return null

  return <LegalCalendarPanel firmId={firmId} />
}