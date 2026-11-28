import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { MARKETING_TRIAL_CTA_HREF, MARKETING_TRIAL_CTA_LABEL } from '@/features/marketing/data/marketing-content'
import { cn } from '@/lib/utils'

export function MarketingTrialCtaLink({
  className,
  showArrow = true,
  onClick,
}: {
  className?: string
  showArrow?: boolean
  onClick?: () => void
}) {
  return (
    <Link to={MARKETING_TRIAL_CTA_HREF} className={cn('inline-flex items-center gap-2', className)} onClick={onClick}>
      {MARKETING_TRIAL_CTA_LABEL}
      {showArrow ? <ArrowRight className="h-4 w-4" /> : null}
    </Link>
  )
}