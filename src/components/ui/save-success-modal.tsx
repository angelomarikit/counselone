import { CheckCircle2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function SaveSuccessModal({
  open,
  title,
  message,
  onClose,
}: {
  open: boolean
  title: string
  message?: string
  onClose: () => void
}) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-midnight-navy/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-success-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-success/25 bg-surface p-6 shadow-(--shadow-elevated)">
        <div className="flex items-start justify-between gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-success/10 text-success">
            <CheckCircle2 className="h-7 w-7" aria-hidden />
          </span>
          <button
            type="button"
            className="rounded-lg p-2 text-muted hover:bg-warm-ivory hover:text-midnight-navy"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <h2 id="save-success-title" className="mt-4 text-xl font-semibold text-midnight-navy">
          {title}
        </h2>
        {message ? <p className="mt-2 text-sm leading-relaxed text-muted">{message}</p> : null}
        <Button type="button" className="mt-6 h-11 w-full" onClick={onClose}>
          Done
        </Button>
      </div>
    </div>
  )
}