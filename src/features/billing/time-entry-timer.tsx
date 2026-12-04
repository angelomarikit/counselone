import { useEffect, useState } from 'react'
import { Play, Square, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'

type TimerState = {
  matterId: string
  description: string
  billable: boolean
  startedAt: number | null
}

const emptyState = (matterId: string): TimerState => ({ matterId, description: '', billable: true, startedAt: null })

function loadState(key: string, fallbackMatter: string): TimerState {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return emptyState(fallbackMatter)
    const p = JSON.parse(raw) as Partial<TimerState>
    return {
      matterId: p.matterId || fallbackMatter,
      description: p.description ?? '',
      billable: p.billable ?? true,
      startedAt: typeof p.startedAt === 'number' ? p.startedAt : null,
    }
  } catch {
    return emptyState(fallbackMatter)
  }
}

export function TimeEntryTimer({
  storageKey,
  matters,
  fixedMatterId,
  loading,
  onSave,
}: {
  /** Keeps a running timer alive across page refreshes and navigation. */
  storageKey: string
  matters: { id: string; reference_number: string; title: string; client_name?: string | null }[]
  fixedMatterId?: string
  loading?: boolean
  onSave: (payload: {
    matter_id: string
    description: string
    duration_minutes: number
    billable: boolean
  }) => Promise<void>
}) {
  const [state, setState] = useState<TimerState>(() => loadState(storageKey, fixedMatterId ?? ''))
  const [now, setNow] = useState(() => Date.now())
  const matterId = fixedMatterId ?? state.matterId
  const running = state.startedAt != null

  useEffect(() => {
    window.localStorage.setItem(storageKey, JSON.stringify(state))
  }, [storageKey, state])

  useEffect(() => {
    if (!running) return
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [running])

  const patch = (p: Partial<TimerState>) => setState((s) => ({ ...s, ...p }))

  const elapsedSec = running && state.startedAt != null ? Math.max(0, Math.floor((now - state.startedAt) / 1000)) : 0

  const start = () => {
    if (!matterId) return
    patch({ startedAt: Date.now() })
    setNow(Date.now())
  }

  const stop = async () => {
    if (state.startedAt == null) return
    const minutes = Math.max(1, Math.round((Date.now() - state.startedAt) / 60000))
    const payload = {
      matter_id: matterId,
      description: state.description.trim(),
      duration_minutes: minutes,
      billable: state.billable,
    }
    await onSave(payload)
    setState((s) => ({ ...s, startedAt: null, description: '' }))
  }

  const discard = () => {
    if (!window.confirm('Discard this running timer without saving?')) return
    setState((s) => ({ ...s, startedAt: null, description: '' }))
  }

  const h = Math.floor(elapsedSec / 3600)
  const m = Math.floor((elapsedSec % 3600) / 60)
  const s = elapsedSec % 60
  const display = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`

  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-midnight-navy">Timer</p>
        {running ? <span className="text-xs font-medium text-success">● Running — safe to refresh or leave this page</span> : null}
      </div>
      <p className="mt-1 text-xs text-muted">
        Pick the client matter, add a description, then press Start. Stop saves the time entry automatically. Rates
        and currency are set when you bill.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {fixedMatterId ? null : (
          <div className="space-y-1">
            <Label className="text-xs text-muted">Client / matter</Label>
            <Select value={matterId} disabled={running} onChange={(e) => patch({ matterId: e.target.value })}>
              <option value="">Select matter…</option>
              {matters.map((mm) => (
                <option key={mm.id} value={mm.id}>
                  {mm.client_name ? `${mm.client_name} — ` : ''}
                  {mm.reference_number} · {mm.title}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div className={fixedMatterId ? 'space-y-1 sm:col-span-2' : 'space-y-1'}>
          <Label className="text-xs text-muted">Description</Label>
          <Input
            value={state.description}
            onChange={(e) => patch({ description: e.target.value })}
            placeholder="What are you working on?"
          />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <span className="font-mono text-3xl tabular-nums text-midnight-navy">{display}</span>
        {!running ? (
          <Button type="button" disabled={!matterId || loading} onClick={start}>
            <Play className="h-4 w-4" /> Start timer
          </Button>
        ) : (
          <>
            <Button type="button" variant="secondary" loading={loading} onClick={() => void stop()}>
              <Square className="h-4 w-4" /> Stop &amp; save entry
            </Button>
            <Button type="button" variant="ghost" onClick={discard}>
              <Trash2 className="h-4 w-4" /> Discard
            </Button>
          </>
        )}
        <label className="ml-auto flex items-center gap-2 text-sm text-midnight-navy">
          <input
            type="checkbox"
            className="size-4 accent-midnight-navy"
            checked={state.billable}
            onChange={(e) => patch({ billable: e.target.checked })}
          />
          Billable
        </label>
      </div>
    </div>
  )
}
