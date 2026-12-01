import { useEffect, useRef, useState } from 'react'
import { Play, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'

export function TimeEntryTimer({
  matters,
  defaultMatterId,
  loading,
  onSave,
}: {
  matters: { id: string; reference_number: string; title: string }[]
  defaultMatterId?: string
  loading?: boolean
  onSave: (payload: { matter_id: string; description: string; duration_minutes: number }) => Promise<void>
}) {
  const [matterId, setMatterId] = useState(defaultMatterId ?? '')
  const [description, setDescription] = useState('')
  const [running, setRunning] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)
  const startedAt = useRef<number | null>(null)

  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => {
      if (startedAt.current != null) setElapsedSec(Math.floor((Date.now() - startedAt.current) / 1000))
    }, 1000)
    return () => window.clearInterval(id)
  }, [running])

  const start = () => {
    if (!matterId) return
    startedAt.current = Date.now()
    setElapsedSec(0)
    setRunning(true)
  }

  const stop = async () => {
    if (!startedAt.current) return
    const minutes = Math.max(1, Math.round(elapsedSec / 60))
    setRunning(false)
    startedAt.current = null
    await onSave({ matter_id: matterId, description: description.trim(), duration_minutes: minutes })
    setElapsedSec(0)
    setDescription('')
  }

  const h = Math.floor(elapsedSec / 3600)
  const m = Math.floor((elapsedSec % 3600) / 60)
  const s = elapsedSec % 60
  const display = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`

  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="text-sm font-medium text-midnight-navy">Timer</p>
      <p className="mt-1 text-xs text-muted">Start tracking, then stop to save a billable time entry (firm default currency).</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-xs text-muted">Matter</Label>
          <Select value={matterId} disabled={running} onChange={(e) => setMatterId(e.target.value)}>
            <option value="">Select matter…</option>
            {matters.map((m) => (
              <option key={m.id} value={m.id}>
                {m.reference_number} — {m.title}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-xs text-muted">Description</Label>
          <Input value={description} disabled={running} onChange={(e) => setDescription(e.target.value)} placeholder="What are you working on?" />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <span className="font-mono text-2xl tabular-nums text-midnight-navy">{display}</span>
        {!running ? (
          <Button type="button" disabled={!matterId || loading} onClick={() => start()}>
            <Play className="h-4 w-4" /> Start
          </Button>
        ) : (
          <Button type="button" variant="secondary" loading={loading} onClick={() => void stop()}>
            <Square className="h-4 w-4" /> Stop &amp; save
          </Button>
        )}
      </div>
    </div>
  )
}