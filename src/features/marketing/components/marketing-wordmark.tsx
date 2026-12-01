import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

export const MARKETING_TAGLINE = 'Your One Partner for Smarter Practice Management'

export function MarketingWordmark({
  to = '/',
  dark = false,
  showTagline = false,
  className,
}: {
  to?: string
  dark?: boolean
  showTagline?: boolean
  className?: string
}) {
  return (
    <Link to={to} className={cn('inline-flex flex-col gap-0.5', className)}>
      <span className="font-display text-2xl font-semibold tracking-tight md:text-[1.65rem]">
        <span className={dark ? 'text-warm-ivory' : 'text-midnight-navy'}>Counsel</span>
        <span className="text-muted-gold">One</span>
      </span>
      {showTagline ? (
        <span className={cn('max-w-[14rem] text-[11px] leading-snug font-medium', dark ? 'text-warm-ivory/85' : 'text-slate-teal')}>
          {MARKETING_TAGLINE}
        </span>
      ) : null}
    </Link>
  )
}