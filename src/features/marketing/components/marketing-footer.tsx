import { Link } from 'react-router-dom'
import { MarketingWordmark } from '@/features/marketing/components/marketing-wordmark'
import { scrollToSection } from '@/features/marketing/hooks/use-scroll-spy'

export function MarketingFooter({ onBookDemo }: { onBookDemo: () => void }) {
  const year = new Date().getFullYear()

  return (
    <footer className="border-t border-border bg-warm-ivory">
      <div className="mx-auto max-w-[1440px] px-[clamp(1rem,5vw,4.5rem)] py-14">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <MarketingWordmark />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-teal">
              Modern legal management software for high-performing law firms — matters, billing, documents, and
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
            ]}
            onBookDemo={onBookDemo}
          />
          <FooterCol
            title="Company"
            links={[
              ['About CounselOne', 'platform'],
              ['Contact', null],
              ['Book a Demo', null],
            ]}
            onBookDemo={onBookDemo}
          />
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-border pt-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} CounselOne. All rights reserved.</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <Link to="/privacy" className="hover:text-midnight-navy">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-midnight-navy">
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
  onBookDemo,
}: {
  title: string
  links: [string, string | null][]
  onBookDemo?: () => void
}) {
  return (
    <div>
      <p className="font-display text-sm font-semibold text-midnight-navy">{title}</p>
      <ul className="mt-3 space-y-2 text-sm text-slate-teal">
        {links.map(([label, sectionId]) => (
          <li key={label}>
            {label === 'Book a Demo' && onBookDemo ? (
              <button type="button" className="hover:text-midnight-navy" onClick={onBookDemo}>
                {label}
              </button>
            ) : label === 'Support' || label === 'Contact' ? (
              <a href="mailto:legal@duecounsel.ph" className="hover:text-midnight-navy">
                {label}
              </a>
            ) : sectionId ? (
              <button type="button" className="hover:text-midnight-navy" onClick={() => scrollToSection(sectionId)}>
                {label}
              </button>
            ) : (
              <button type="button" className="hover:text-midnight-navy" onClick={() => scrollToSection('integrations')}>
                {label}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}