export type CalendarUrgency = 'past' | 'critical' | 'soon' | 'normal'

export type CalendarTab = 'all' | 'court' | 'filing' | 'tasks' | 'sync'

export type CalendarView = 'month' | 'week' | 'day' | 'list'

export function startOfDay(d: Date) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

export function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1)
}

export function endOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0)
}

export function addMonths(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth() + n, 1)
}

export function sameCalendarDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

/** Sunday-start month grid (leading/trailing days from adjacent months). */
export function buildMonthGrid(cursor: Date): Date[] {
  const first = startOfMonth(cursor)
  const start = new Date(first)
  start.setDate(first.getDate() - first.getDay())
  const cells: Date[] = []
  for (let i = 0; i < 42; i++) {
    const day = new Date(start)
    day.setDate(start.getDate() + i)
    cells.push(day)
  }
  return cells
}

export function eventUrgency(startsAt: string, kind: string): CalendarUrgency {
  const start = startOfDay(new Date(startsAt))
  const today = startOfDay(new Date())
  const diffDays = Math.round((start.getTime() - today.getTime()) / 86_400_000)
  if (diffDays < 0 && (kind === 'deadline' || kind === 'hearing')) return 'past'
  if (diffDays <= 3) return 'critical'
  if (diffDays <= 7) return 'soon'
  return 'normal'
}

export function taskUrgency(dueAt: string, priority: string): CalendarUrgency {
  const u = eventUrgency(dueAt, 'deadline')
  if (priority === 'urgent' || priority === 'high') return u === 'normal' ? 'soon' : u
  return u
}

export function monthLabel(d: Date) {
  return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(d)
}

export function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function toIcsDate(iso: string, allDay: boolean) {
  const d = new Date(iso)
  if (allDay) {
    const y = d.getUTCFullYear()
    const m = String(d.getUTCMonth() + 1).padStart(2, '0')
    const day = String(d.getUTCDate()).padStart(2, '0')
    return `${y}${m}${day}`
  }
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}