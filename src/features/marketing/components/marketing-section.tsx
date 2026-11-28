import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export const MARKETING_X = 'px-[clamp(1rem,5vw,4.5rem)]'

export function MarketingSection({
  id,
  children,
  className,
  innerClassName,
}: {
  id?: string
  children: ReactNode
  className?: string
  innerClassName?: string
}) {
  return (
    <section id={id} className={cn('w-full scroll-mt-24', className)}>
      <div className={cn(MARKETING_X, 'mx-auto w-full max-w-[1440px]', innerClassName)}>{children}</div>
    </section>
  )
}

export function SectionEyebrow({ children, light }: { children: ReactNode; light?: boolean }) {
  return (
    <p
      className={cn(
        'text-[11px] font-semibold tracking-[0.22em] uppercase',
        light ? 'text-muted-gold' : 'text-muted-gold',
      )}
    >
      {children}
    </p>
  )
}

export function SectionTitle({ children, light }: { children: ReactNode; light?: boolean }) {
  return (
    <h2
      className={cn(
        'font-display text-[clamp(1.75rem,3.2vw,2.65rem)] leading-[1.12] font-semibold tracking-tight',
        light ? 'text-warm-ivory' : 'text-midnight-navy',
      )}
    >
      {children}
    </h2>
  )
}