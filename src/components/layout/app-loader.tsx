import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export type AppLoaderProps = {
  /** Shown below the mark; keep short for screen readers. */
  label?: string
  /** `fullscreen` covers the viewport (auth/bootstrap). `content` centers in the parent (shell main). */
  variant?: 'fullscreen' | 'content'
  className?: string
}

export function AppLoader({
  label = 'Loading…',
  variant = 'fullscreen',
  className,
}: AppLoaderProps) {
  const body = (
    <div
      className={cn('flex flex-col items-center justify-center gap-5 text-center', className)}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
    >
      <div className="flex flex-col items-center gap-3">
        <div className="font-display text-[1.75rem] font-semibold tracking-tight text-midnight-navy">
          Counsel<span className="text-muted-gold">One</span>
        </div>
        <Loader2 className="h-9 w-9 animate-spin text-slate-teal" strokeWidth={1.75} />
      </div>
      <p className="max-w-xs text-sm text-muted">{label}</p>
    </div>
  )

  if (variant === 'content') {
    return <div className="flex min-h-[min(420px,50vh)] w-full items-center justify-center py-16">{body}</div>
  }

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-warm-ivory px-4">{body}</div>
  )
}