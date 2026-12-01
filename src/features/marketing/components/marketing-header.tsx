import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { MarketingWordmark } from '@/features/marketing/components/marketing-wordmark'
import { scrollToSection } from '@/features/marketing/hooks/use-scroll-spy'
import { MARKETING_CONTAINER } from '@/features/marketing/components/marketing-section'
import { MarketingTrialCtaLink } from '@/features/marketing/components/marketing-trial-cta-link'
import { cn } from '@/lib/utils'

const NAV = [
  { id: 'platform', label: 'Platform' },
  { id: 'features', label: 'Features' },
  { id: 'enterprise', label: 'Enterprise' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'security', label: 'Security' },
  { id: 'integrations', label: 'Integrations' },
] as const

export function MarketingHeader() {
  const [open, setOpen] = useState(false)

  const go = (id: string) => {
    scrollToSection(id)
    setOpen(false)
  }

  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-warm-ivory/92 backdrop-blur-md">
      <div className={cn(MARKETING_CONTAINER, 'flex h-14 items-center justify-between gap-3 sm:h-[4.25rem] sm:gap-4')}>
        <MarketingWordmark showTagline className="hidden sm:flex" />
        <MarketingWordmark className="sm:hidden" />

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
          <MarketingTrialCtaLink
            showArrow={false}
            className="inline-flex h-10 max-w-[11rem] items-center justify-center rounded-lg border border-muted-gold bg-muted-gold px-3 text-center text-xs font-medium leading-tight text-white transition-colors hover:bg-[#a68850] sm:max-w-none sm:px-4 sm:text-sm"
          />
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
        <div className={cn(MARKETING_CONTAINER, 'flex flex-col gap-1 py-4')}>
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
          <MarketingTrialCtaLink
            showArrow={false}
            className="mt-2 justify-center rounded-lg bg-muted-gold px-3 py-2.5 text-center text-sm font-medium text-white"
            onClick={() => setOpen(false)}
          />
        </div>
      </div>
    </header>
  )
}