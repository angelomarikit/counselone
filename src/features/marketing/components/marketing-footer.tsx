import { Link } from 'react-router-dom'
import { MarketingWordmark } from '@/features/marketing/components/marketing-wordmark'
import { MARKETING_CONTAINER } from '@/features/marketing/components/marketing-section'
import { scrollToSection } from '@/features/marketing/hooks/use-scroll-spy'
import { MARKETING_TRIAL_CTA_HREF, MARKETING_TRIAL_CTA_LABEL } from '@/features/marketing/data/marketing-content'
import { cn } from '@/lib/utils'

export function MarketingFooter() {
  const year = new Date().getFullYear()

  return (
    <footer className="border-t border-border bg-warm-ivory">
      <div className={cn(MARKETING_CONTAINER, 'py-12 sm:py-14')}>
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <MarketingWordmark />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-teal">
              Practice management for solo lawyers and small firms — matters, billing, documents, and
              governance in one connected workspace.
            </p>
          </div>
          <FooterCol
            title="Product"
            links={[
              ['Platform', 'platform'],
              ['Features', 'features'],
              ['Enterprise', 'enterprise'],
              ['Pricing', 'pricing'],
              ['Integrations', 'integrations'],
            ]}
          />
          <FooterCol
            title="Resources"
            links={[
              ['FAQ', 'integrations'],
              ['Support', null],
              ['Privacy Policy', null],
            ]}
          />
          <FooterCol
            title="Company"
            links={[
              ['About CounselOne', 'platform'],
              ['Contact', null],
              [MARKETING_TRIAL_CTA_LABEL, null],
            ]}
          />
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-border pt-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} CounselOne. All rights reserved.</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <Link to="/privacy-policy" className="cursor-pointer hover:text-midnight-navy">
              Privacy Policy
            </Link>
            <Link to="/terms" className="cursor-pointer hover:text-midnight-navy">
              Terms of Service
            </Link>
          </div>
        </div>
      </div>
    </footer>
  )
}

function FooterCol({
  title,
  links,
}: {
  title: string
  links: [string, string | null][]
}) {
  return (
    <div>
      <p className="font-display text-sm font-semibold text-midnight-navy">{title}</p>
      <ul className="mt-3 space-y-2 text-sm text-slate-teal">
        {links.map(([label, sectionId]) => (
          <li key={label}>
            {label === MARKETING_TRIAL_CTA_LABEL ? (
              <Link to={MARKETING_TRIAL_CTA_HREF} className="cursor-pointer hover:text-midnight-navy">
                {label}
              </Link>
            ) : label === 'Privacy Policy' ? (
              <Link to="/privacy-policy" className="cursor-pointer hover:text-midnight-navy">
                {label}
              </Link>
            ) : label === 'Support' || label === 'Contact' ? (
              <a href="mailto:legal@duecounsel.ph" className="cursor-pointer hover:text-midnight-navy">
                {label}
              </a>
            ) : sectionId ? (
              <button
                type="button"
                className="cursor-pointer hover:text-midnight-navy"
                onClick={() => scrollToSection(sectionId)}
              >
                {label}
              </button>
            ) : (
              <button
                type="button"
                className="cursor-pointer hover:text-midnight-navy"
                onClick={() => scrollToSection('integrations')}
              >
                {label}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}