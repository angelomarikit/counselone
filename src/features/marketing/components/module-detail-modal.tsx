import { ArrowRight, X } from 'lucide-react'
import type { ModuleCard } from '@/features/marketing/data/marketing-content'
import { Button } from '@/components/ui/button'

export function ModuleDetailModal({
  module,
  onClose,
  onBookDemo,
}: {
  module: ModuleCard | null
  onClose: () => void
  onBookDemo: () => void
}) {
  if (!module) return null
  const Icon = module.icon
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-midnight-navy/45 p-4 sm:items-center">
      <div className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-surface shadow-(--shadow-elevated)">
        <div className="flex items-start justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-warm-ivory text-slate-teal">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <h2 className="font-display text-xl font-semibold text-midnight-navy">{module.title}</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-md p-1 text-muted hover:bg-warm-ivory" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-4 px-5 py-5">
          <p className="text-sm leading-relaxed text-slate-teal">{module.summary}</p>
          <ul className="list-disc space-y-2 pl-5 text-sm text-midnight-navy/90">
            {module.bullets.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
          <Button
            type="button"
            className="w-full border-muted-gold bg-muted-gold hover:bg-[#a68850]"
            onClick={() => {
              onClose()
              onBookDemo()
            }}
          >
            Book a Demo <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}