import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

export function MarketingWordmark({
  to = '/',
  dark = false,
  className,
}: {
  to?: string
  dark?: boolean
  className?: string
}) {
  return (
    <Link to={to} className={cn('inline-flex flex-col gap-0.5', className)}>
      <span className="font-display text-2xl font-semibold tracking-tight md:text-[1.65rem]">
        <span className={dark ? 'text-warm-ivory' : 'text-midnight-navy'}>Counsel</span>
        <span className="text-muted-gold">One</span>
      </span>
    </Link>
  )
}