import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'

export interface BreadcrumbItem {
  label: string
  href?: string | undefined
}

export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-sm text-muted md:flex">
      {items.map((item, index) => {
        const isLast = index === items.length - 1
        return (
          <span key={`${item.label}-${index}`} className="inline-flex items-center gap-1">
            {item.href && !isLast ? (
              <Link to={item.href} className="hover:text-midnight-navy">
                {item.label}
              </Link>
            ) : (
              <span className={isLast ? 'font-medium text-midnight-navy' : undefined}>{item.label}</span>
            )}
            {!isLast ? <ChevronRight className="h-3.5 w-3.5" aria-hidden /> : null}
          </span>
        )
      })}
    </nav>
  )
}