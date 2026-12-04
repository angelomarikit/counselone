import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Briefcase,
  Calendar,
  ChevronRight,
  FileText,
  Landmark,
  LineChart,
  Timer,
} from 'lucide-react'
import { MarketingSection, SectionEyebrow, SectionTitle } from '@/features/marketing/components/marketing-section'
import { HeroProductShowcase } from '@/features/marketing/components/hero-product-showcase'
import { Check } from 'lucide-react'
import { scrollToSection } from '@/features/marketing/hooks/use-scroll-spy'
import type { ModuleCard } from '@/features/marketing/data/marketing-content'
import { MarketingTrialCtaLink } from '@/features/marketing/components/marketing-trial-cta-link'
import {
  CORE_MODULES,
  ENTERPRISE_CARDS,
  FAQ_ITEMS,
  LIFECYCLE_STAGES,
} from '@/features/marketing/data/marketing-content'
import { cn } from '@/lib/utils'

const PLATFORM_CARDS = [
  { title: 'Matters', desc: 'Manage legal matters from client intake to closure.', icon: Briefcase },
  { title: 'Documents', desc: 'Organize, retrieve, and manage firm documents.', icon: FileText },
  { title: 'Workflows', desc: 'Coordinate deadlines, tasks, and recurring processes.', icon: Calendar },
  { title: 'Billing', desc: 'Track billable time, invoices, and collections.', icon: Timer },
  { title: 'Trust Accounts', desc: 'Manage client funds and retainer balances.', icon: Landmark },
  { title: 'Governance and Reporting', desc: 'Operational visibility and access controls.', icon: LineChart },
] as const

const HERO_FEATURE_HIGHLIGHTS = [
  'Time tracking',
  'Billing & invoice generation',
  'Matters & document management',
  'Calendar, tasks & deadlines',
  'Client intake & contacts',
] as const

export function HeroSection() {
  return (
    <MarketingSection className="overflow-hidden bg-warm-ivory pt-10 pb-14 sm:pt-12 sm:pb-16 md:pt-16 md:pb-24">
      <div className="grid items-center gap-8 sm:gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.88fr)] lg:gap-10 lg:items-center xl:grid-cols-[minmax(0,54%)_minmax(0,44%)] xl:gap-12">
        <div className="min-w-0 sm:pl-8 md:pl-14 lg:pl-24 xl:pl-32 2xl:pl-40">
          <p className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.22em] text-muted-gold uppercase">
            <span className="h-px w-8 bg-muted-gold" aria-hidden />
            Legal practice management, reimagined
          </p>
          <h1 className="mt-4 font-display text-[clamp(2rem,4.5vw,3.75rem)] leading-[1.08] font-semibold tracking-tight text-midnight-navy">
            Everything your legal practice needs. In one place.
          </h1>
          <p className="mt-6 max-w-[26rem] text-base leading-[1.55] text-pretty text-slate-teal sm:max-w-[28rem] md:max-w-[30rem] lg:max-w-[32rem] xl:max-w-[34rem]">
            Everything your legal practice needs, seamlessly integrated and refreshingly simple.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <MarketingTrialCtaLink className="h-11 rounded-lg bg-muted-gold px-5 text-sm font-medium text-white hover:bg-[#a68850] sm:text-base" />
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="inline-flex h-11 items-center rounded-lg border border-midnight-navy/25 px-5 text-sm font-medium text-midnight-navy hover:bg-white"
            >
              Explore Features
            </button>
          </div>
          <ul className="mt-8 flex flex-col gap-2 text-sm text-slate-teal sm:flex-row sm:flex-wrap sm:gap-x-6">
            {HERO_FEATURE_HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-muted-gold" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <HeroProductShowcase />
      </div>
    </MarketingSection>
  )
}

export function PlatformSection() {
  return (
    <MarketingSection id="platform" className="bg-warm-ivory pt-16 pb-8 md:pt-24 md:pb-10">
      <div className="mx-auto max-w-4xl text-center">
        <SectionEyebrow>The CounselOne platform</SectionEyebrow>
        <div className="mt-3">
          <SectionTitle>An integrated platform for the business of law</SectionTitle>
          <span className="mx-auto mt-4 block h-0.5 w-12 bg-muted-gold" aria-hidden />
        </div>
        <p className="mx-auto mt-6 max-w-3xl text-sm leading-relaxed text-slate-teal sm:text-base">
          CounselOne combines legal matter management, documents, workflows, billing, client funds and firm governance into
          one connected workspace.
        </p>
      </div>
      <div className="mt-8 grid grid-cols-1 gap-4 sm:mt-10 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 2xl:grid-cols-6">
        {PLATFORM_CARDS.map((card) => {
          const Icon = card.icon
          return (
            <div
              key={card.title}
              className="min-h-[10.5rem] rounded-2xl border border-border/80 bg-surface p-5 shadow-sm transition-shadow hover:shadow-(--shadow-card) sm:min-h-[11rem] sm:p-6"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-muted-gold/15 text-muted-gold">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <p className="mt-4 font-display text-base font-semibold text-midnight-navy md:text-lg">{card.title}</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-teal">{card.desc}</p>
            </div>
          )
        })}
      </div>
    </MarketingSection>
  )
}

export function CoreModulesSection({ onLearnMore }: { onLearnMore: (m: ModuleCard) => void }) {
  return (
    <MarketingSection id="features" className="bg-warm-ivory py-16 md:py-24">
      <div className="mx-auto max-w-4xl text-center">
        <SectionEyebrow>/ Core modules</SectionEyebrow>
        <div className="mt-3">
          <SectionTitle>Powerful, integrated modules for modern legal practice</SectionTitle>
          <span className="mx-auto mt-4 block h-0.5 w-12 bg-muted-gold" aria-hidden />
        </div>
        <p className="mx-auto mt-6 max-w-3xl text-sm leading-relaxed text-slate-teal sm:text-base">
          Everything your legal practice needs, seamlessly integrated and refreshingly simple.
        </p>
      </div>
      <div className="mt-10 grid grid-cols-1 gap-4 sm:mt-12 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
        {CORE_MODULES.map((module) => {
          const Icon = module.icon
          return (
            <article
              key={module.id}
              className="group flex min-h-[11rem] flex-col rounded-2xl border border-border/70 bg-surface p-5 shadow-sm transition-shadow hover:shadow-(--shadow-card) sm:min-h-[11.5rem] sm:p-6"
            >
              <div className="flex gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-warm-ivory text-midnight-navy sm:h-12 sm:w-12">
                  <Icon className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-base font-semibold text-midnight-navy sm:text-lg">{module.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-teal">{module.summary}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onLearnMore(module)}
                className="mt-auto flex items-center justify-end pt-4 text-muted-gold transition-transform group-hover:translate-x-0.5"
                aria-label={`Learn more about ${module.title}`}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </article>
          )
        })}
      </div>
    </MarketingSection>
  )
}

export function EnterpriseSection() {
  return (
    <MarketingSection id="enterprise" className="bg-midnight-navy py-16 text-warm-ivory md:py-24">
      <div className="mx-auto max-w-4xl text-center">
        <SectionEyebrow light>Enterprise capabilities</SectionEyebrow>
        <div className="mt-3">
          <SectionTitle light>Enterprise capabilities for complex legal organizations</SectionTitle>
          <span className="mx-auto mt-4 block h-0.5 w-12 bg-muted-gold" aria-hidden />
        </div>
        <p className="mx-auto mt-6 max-w-3xl text-sm leading-relaxed text-warm-ivory/80 sm:text-base">
          Power, control, and flexibility to run a large, multi-team practice—with the security, governance, and visibility
          enterprise firms require.
        </p>
      </div>
      <ul className="mt-12 border-t border-white/12 sm:mt-14 md:columns-2 md:[column-gap:2.75rem] lg:columns-3 lg:[column-gap:3.5rem]">
        {ENTERPRISE_CARDS.map((card, index) => {
          const Icon = card.icon
          return (
            <li
              key={card.title}
              className="group relative break-inside-avoid border-b border-white/12 py-6 sm:py-7"
            >
              <div className="flex gap-4 sm:gap-5">
                <div className="flex shrink-0 flex-col items-center gap-2" aria-hidden>
                  <span className="font-display text-[11px] font-semibold tracking-widest text-muted-gold/70">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="flex h-10 w-10 items-center justify-center rounded-full border border-muted-gold/35 bg-muted-gold/10 text-muted-gold transition-colors group-hover:border-muted-gold/60 group-hover:bg-muted-gold/20 sm:h-11 sm:w-11">
                    <Icon className="h-4 w-4 sm:h-[1.125rem] sm:w-[1.125rem]" />
                  </span>
                </div>
                <div className="min-w-0 flex-1 pt-0.5">
                  <p className="font-display text-base font-semibold text-warm-ivory sm:text-[1.05rem]">{card.title}</p>
                  <p className="mt-2 text-sm leading-relaxed text-warm-ivory/65">{card.description}</p>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </MarketingSection>
  )
}

export function LifecycleSection() {
  const [active, setActive] = useState(0)
  const stage = LIFECYCLE_STAGES[active]!
  const Icon = stage.icon

  return (
    <MarketingSection className="bg-warm-ivory pt-16 pb-8 md:pt-24 md:pb-10">
      <SectionEyebrow>/ How it works</SectionEyebrow>
      <div className="mt-3 grid gap-4 lg:grid-cols-2 lg:items-end xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <SectionTitle>The complete matter lifecycle, in one platform</SectionTitle>
        <p className="text-sm leading-relaxed text-slate-teal sm:text-base lg:border-l lg:border-muted-gold/30 lg:py-1 lg:pl-6">
          From the first client inquiry to final matter closure, CounselOne connects every stage of legal practice
          management. Signed engagement agreements activate eligible matters after required conflict clearance.
        </p>
      </div>

      <div className="mt-10 hidden w-full items-stretch gap-0.5 lg:flex xl:gap-1">
        {LIFECYCLE_STAGES.map((s, i) => {
          const SIcon = s.icon
          return (
            <div key={s.id} className="contents">
              <button
                type="button"
                onClick={() => setActive(i)}
                className={cn(
                  'flex min-h-[7.5rem] min-w-0 flex-1 flex-col items-center justify-center rounded-xl border px-1.5 py-3 text-center text-[10px] font-medium transition-colors xl:min-h-[8rem] xl:px-2 xl:text-[11px]',
                  'highlight' in s && s.highlight ? 'border-muted-gold/50 bg-muted-gold/12' : 'border-border bg-surface',
                  active === i && 'ring-2 ring-slate-teal/35',
                )}
              >
                <SIcon className="mb-2 h-5 w-5 shrink-0 text-slate-teal" aria-hidden />
                <span className="text-pretty leading-snug">{s.title}</span>
              </button>
              {i < LIFECYCLE_STAGES.length - 1 ? (
                <ChevronRight className="my-auto h-3.5 w-3.5 shrink-0 text-muted-gold xl:h-4 xl:w-4" aria-hidden />
              ) : null}
            </div>
          )
        })}
      </div>

      <ol className="mt-8 space-y-3 lg:hidden">
        {LIFECYCLE_STAGES.map((s, i) => (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => setActive(i)}
              className={cn(
                'w-full rounded-xl border px-4 py-3 text-left text-sm',
                'highlight' in s && s.highlight ? 'border-muted-gold/40 bg-muted-gold/10' : 'border-border bg-surface',
              )}
            >
              {s.title}
            </button>
          </li>
        ))}
      </ol>

      <div className="mt-4 rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <Icon className="h-6 w-6 text-muted-gold" aria-hidden />
          <div>
            <p className="font-display text-lg font-semibold text-midnight-navy">{stage.title}</p>
            <p className="mt-2 text-sm text-slate-teal">{stage.description}</p>
          </div>
        </div>
      </div>
    </MarketingSection>
  )
}

export function SecuritySection() {
  return (
    <MarketingSection id="security" className="bg-warm-ivory pt-6 pb-14 md:pt-8 md:pb-20">
      <div className="grid gap-8 sm:gap-10 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-center xl:gap-12">
        <div className="mr-auto w-full max-w-xl overflow-hidden rounded-2xl border border-border lg:max-w-none">
          <img
            src="/marketing/security/shield-showcase.jpg"
            alt="Illustration of a secured shield with padlock representing firm data protection and cloud security"
            className="aspect-4/3 w-full object-cover object-center"
            loading="lazy"
          />
        </div>
        <div className="lg:pl-4 xl:pl-10 2xl:pl-16">
          <SectionEyebrow>Security and trust</SectionEyebrow>
          <SectionTitle>Enterprise-grade security and governance for your firm</SectionTitle>
          <p className="mt-4 text-sm leading-relaxed text-slate-teal sm:text-base">
            CounselOne is designed around confidentiality, controlled access and accountable legal practice management.
          </p>
          <MarketingTrialCtaLink className="mt-6 h-11 rounded-lg bg-muted-gold px-5 text-sm font-medium text-white hover:bg-[#a68850] sm:text-base" />
        </div>
      </div>
    </MarketingSection>
  )
}

export function IntegrationsFaqSection() {
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  return (
    <MarketingSection id="integrations" className="bg-white py-16 md:py-24">
      <SectionTitle>Connect the tools your firm already uses</SectionTitle>
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
        {[
          { name: 'Google Calendar', status: 'Available when configured' },
          { name: 'Microsoft Outlook', status: 'Available when configured' },
          { name: 'Document import & export', status: 'Available' },
          { name: 'Email notifications', status: 'Invoice, reminder, and invitation email via Resend (contact.counselone.online)' },
        ].map((item) => (
          <div key={item.name} className="rounded-2xl border border-border bg-warm-ivory/40 p-5 sm:p-6">
            <p className="text-base font-medium text-midnight-navy">{item.name}</p>
            <p className="mt-1.5 text-sm text-slate-teal">{item.status}</p>
          </div>
        ))}
      </div>

      <div className="mx-auto mt-14 w-full max-w-3xl lg:max-w-4xl">
        <h2 className="text-center font-display text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-midnight-navy">
          Frequently asked questions
        </h2>
        <div className="mt-6 divide-y divide-border rounded-2xl border border-border bg-surface shadow-sm">
          {FAQ_ITEMS.map((item, i) => (
            <div key={item.q}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-midnight-navy sm:px-6 sm:text-base"
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
              >
                {item.q}
                <ChevronRight className={cn('h-4 w-4 shrink-0 transition-transform', openFaq === i && 'rotate-90')} />
              </button>
              {openFaq === i ? (
                <p className="px-5 pb-4 text-left text-sm leading-relaxed text-slate-teal sm:px-6 sm:text-base">{item.a}</p>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </MarketingSection>
  )
}

export function FinalCtaSection() {
  return (
    <MarketingSection className="bg-midnight-navy py-16 text-warm-ivory md:py-20">
      <div className="mx-auto max-w-3xl text-center">
        <p className="text-[11px] font-semibold tracking-[0.2em] text-muted-gold uppercase">Take the next step</p>
        <h2 className="mt-3 font-display text-[clamp(1.75rem,3vw,2.65rem)] font-semibold leading-tight">
          Ready to modernize your legal practice?
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-warm-ivory/85 sm:text-base">
          See how CounselOne can help you run a more efficient, compliant, and client-centered firm with a personalized demo.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <MarketingTrialCtaLink className="h-11 rounded-lg bg-muted-gold px-6 text-sm font-medium text-white hover:bg-[#a68850]" />
          <Link
            to="/login"
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/35 px-6 text-sm font-medium text-warm-ivory hover:bg-white/10"
          >
            Log In <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </MarketingSection>
  )
}