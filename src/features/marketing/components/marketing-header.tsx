import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { MarketingWordmark } from '@/features/marketing/components/marketing-wordmark'
import { scrollToSection } from '@/features/marketing/hooks/use-scroll-spy'
import { cn } from '@/lib/utils'

const NAV = [
  { id: 'platform', label: 'Platform' },
  { id: 'features', label: 'Features' },
  { id: 'enterprise', label: 'Enterprise' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'security', label: 'Security' },
  { id: 'integrations', label: 'Integrations' },
] as const

export function MarketingHeader({ onBookDemo }: { onBookDemo: () => void }) {
  const [open, setOpen] = useState(false)

  const go = (id: string) => {
    scrollToSection(id)
    setOpen(false)
  }

  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-warm-ivory/92 backdrop-blur-md">
      <div className="flex h-[4.25rem] items-center justify-between gap-4 px-[clamp(1rem,5vw,4.5rem)]">
        <MarketingWordmark />

        <nav className="hidden items-center gap-8 lg:flex" aria-label="Primary">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              className="text-sm font-medium text-midnight-navy/85 transition-colors hover:text-slate-teal"
              onClick={() => go(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="hidden items-center gap-2 sm:flex">
          <Link
            to="/login"
            className="inline-flex h-10 items-center justify-center rounded-lg border border-midnight-navy/25 bg-transparent px-4 text-sm font-medium text-midnight-navy transition-colors hover:bg-white"
          >
            Log In
          </Link>
          <button
            type="button"
            onClick={onBookDemo}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-muted-gold bg-muted-gold px-4 text-sm font-medium text-white transition-colors hover:bg-[#a68850]"
          >
            Book a Demo
          </button>
        </div>

        <button
          type="button"
          className="rounded-lg p-2 text-midnight-navy lg:hidden"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      <div
        className={cn(
          'border-t border-border/70 bg-warm-ivory lg:hidden',
          open ? 'block' : 'hidden',
        )}
      >
        <div className="flex flex-col gap-1 px-4 py-4">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-midnight-navy hover:bg-white"
              onClick={() => go(item.id)}
            >
              {item.label}
            </button>
          ))}
          <Link to="/login" className="rounded-lg px-3 py-2.5 text-sm font-medium text-midnight-navy hover:bg-white" onClick={() => setOpen(false)}>
            Log In
          </Link>
          <button
            type="button"
            className="mt-2 rounded-lg bg-muted-gold px-3 py-2.5 text-sm font-medium text-white"
            onClick={() => {
              onBookDemo()
              setOpen(false)
            }}
          >
            Book a Demo
          </button>
        </div>
      </div>
    </header>
  )
}