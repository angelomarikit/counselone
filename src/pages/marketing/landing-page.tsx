import { useEffect, useMemo, useState } from 'react'
import { saveRegistrationPricing } from '@/lib/registration-session'
import { useAuth } from '@/features/auth/auth-context'
import { MarketingFooter } from '@/features/marketing/components/marketing-footer'
import { MarketingHeader } from '@/features/marketing/components/marketing-header'
import { QuoteRequestModal } from '@/features/marketing/components/marketing-lead-modals'
import { ModuleDetailModal } from '@/features/marketing/components/module-detail-modal'
import { MarketingPricingSection } from '@/features/marketing/sections/marketing-pricing-section'
import {
  CoreModulesSection,
  EnterpriseSection,
  FinalCtaSection,
  HeroSection,
  IntegrationsFaqSection,
  LifecycleSection,
  PlatformSection,
  SecuritySection,
} from '@/features/marketing/sections/marketing-sections'
import type { ModuleCard } from '@/features/marketing/data/marketing-content'
import {
  type PricingSelection,
  calculateMarketingPrice,
} from '@/lib/marketing-pricing'

const DEFAULT_PRICING: PricingSelection = {
  packageId: 'professional',
  seats: 1,
  addonIds: ['integrations_plus'],
  billing: 'annual',
  currency: 'PHP',
}

export function LandingPage() {
  const { session, isLoading } = useAuth()
  const [quoteOpen, setQuoteOpen] = useState(false)
  const [module, setModule] = useState<ModuleCard | null>(null)
  const [pricing, setPricing] = useState<PricingSelection>(DEFAULT_PRICING)

  const breakdown = useMemo(() => calculateMarketingPrice(pricing), [pricing])

  useEffect(() => {
    saveRegistrationPricing(pricing)
  }, [pricing])

  useEffect(() => {
    document.title = 'CounselOne | Legal Practice Management Software'
    const desc = document.querySelector('meta[name="description"]')
    if (desc) {
      desc.setAttribute(
        'content',
        'Manage legal matters, documents, workflows, billing and firm operations with CounselOne, a connected legal practice management platform.',
      )
    }
  }, [])

  return (
    <div className="min-h-screen bg-warm-ivory">
      {!isLoading && session ? (
        <div className="border-b border-border bg-slate-teal/10 px-4 py-2 text-center text-xs text-slate-teal">
          Signed in —{' '}
          <a href="/app" className="font-medium text-midnight-navy underline">
            open your workspace
          </a>
        </div>
      ) : null}
      <MarketingHeader />
      <main>
        <HeroSection />
        <PlatformSection />
        <MarketingPricingSection
          selection={pricing}
          onChange={setPricing}
        />
        <CoreModulesSection onLearnMore={setModule} />
        <EnterpriseSection />
        <LifecycleSection />
        <SecuritySection />
        <IntegrationsFaqSection />
        <FinalCtaSection />
      </main>
      <MarketingFooter />

      <ModuleDetailModal module={module} onClose={() => setModule(null)} />
      <QuoteRequestModal
        open={quoteOpen}
        onClose={() => setQuoteOpen(false)}
        selection={pricing}
        breakdown={breakdown}
      />
    </div>
  )
}