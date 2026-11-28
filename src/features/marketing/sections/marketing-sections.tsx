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
import { CORE_MODULES, ENTERPRISE_CARDS, FAQ_ITEMS, LIFECYCLE_STAGES, SECURITY_CARDS } from '@/features/marketing/data/marketing-content'
import { cn } from '@/lib/utils'

const PLATFORM_CARDS = [
  { title: 'Matters', desc: 'Manage legal matters from client intake to closure.', icon: Briefcase },
  { title: 'Documents', desc: 'Organize, retrieve, and manage firm documents.', icon: FileText },
  { title: 'Workflows', desc: 'Coordinate deadlines, tasks, and recurring processes.', icon: Calendar },
  { title: 'Billing', desc: 'Track billable time, invoices, and collections.', icon: Timer },
  { title: 'Trust Accounts', desc: 'Manage client funds and retainer balances.', icon: Landmark },
  { title: 'Governance and Reporting', desc: 'Operational visibility and access controls.', icon: LineChart },
] as const

export function HeroSection({ onBookDemo }: { onBookDemo: () => void }) {
  return (
    <MarketingSection className="overflow-hidden bg-warm-ivory pt-12 pb-16 md:pt-16 md:pb-24">
      <div className="grid items-center gap-12 lg:grid-cols-2">
        <div className="max-w-xl">
          <p className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.22em] text-muted-gold uppercase">
            <span className="h-px w-8 bg-muted-gold" aria-hidden />
            Legal practice management, reimagined
          </p>
          <h1 className="mt-4 font-display text-[clamp(2rem,4vw,3.15rem)] leading-[1.08] font-semibold text-midnight-navy">
            Modern legal practice management for high-performing firms
          </h1>
          <p className="mt-5 text-base leading-relaxed text-slate-teal">
            CounselOne brings matters, documents, workflows, billing and firm operations together in one connected
            platform, helping legal teams work efficiently, serve clients better and grow with confidence.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onBookDemo}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-muted-gold px-5 text-sm font-medium text-white hover:bg-[#a68850]"
            >
              Book a Demo <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="inline-flex h-11 items-center rounded-lg border border-midnight-navy/25 px-5 text-sm font-medium text-midnight-navy hover:bg-white"
            >
              Explore Features
            </button>
          </div>
          <ul className="mt-8 flex flex-col gap-2 text-sm text-slate-teal sm:flex-row sm:flex-wrap sm:gap-x-6">
            {['All-in-one legal workspace', 'Built for legal teams', 'Centralized firm operations'].map((item) => (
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
    <MarketingSection id="platform" className="relative overflow-hidden bg-warm-ivory py-16 md:py-24">
      <img
        src="/marketing/architecture/columns-light.jpg"
        alt=""
        className="pointer-events-none absolute top-8 right-0 hidden h-72 w-auto max-w-[42%] object-cover object-right opacity-90 lg:block"
        loading="lazy"
      />
      <SectionEyebrow>The CounselOne platform</SectionEyebrow>
      <div className="relative mt-3 max-w-3xl">
        <SectionTitle>An integrated platform for the business of law</SectionTitle>
        <span className="mt-4 inline-block h-0.5 w-12 bg-muted-gold" aria-hidden />
        <p className="mt-4 text-sm leading-relaxed text-slate-teal md:text-base">
          CounselOne combines legal matter management, documents, workflows, billing, client funds and firm governance into
          one connected workspace.
        </p>
      </div>
      <div className="relative mt-12 grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        {PLATFORM_CARDS.map((card) => {
          const Icon = card.icon
          return (
            <div
              key={card.title}
              className="rounded-xl border border-border/80 bg-surface p-4 shadow-sm transition-shadow hover:shadow-(--shadow-card)"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted-gold/15 text-muted-gold">
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              <p className="mt-3 font-display text-sm font-semibold text-midnight-navy">{card.title}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-teal">{card.desc}</p>
            </div>
          )
        })}
      </div>
    </MarketingSection>
  )
}

export function CoreModulesSection({ onLearnMore }: { onLearnMore: (m: ModuleCard) => void }) {
  return (
    <MarketingSection id="features" className="relative overflow-hidden bg-warm-ivory py-16 md:py-24">
      <img
        src="/marketing/architecture/columns-light.jpg"
        alt=""
        className="pointer-events-none absolute top-0 right-0 hidden h-48 w-auto max-w-[36%] object-cover object-top opacity-80 lg:block"
        loading="lazy"
      />
      <SectionEyebrow>/ Core modules</SectionEyebrow>
      <div className="relative mt-3 grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(200px,1fr)] lg:items-end">
        <SectionTitle>Powerful, integrated modules for modern legal practice</SectionTitle>
        <p className="max-w-md border-l-2 border-muted-gold/50 py-1 pl-6 text-sm leading-relaxed text-slate-teal">
          A comprehensive suite of connected legal practice management capabilities for modern law firms and legal teams.
        </p>
      </div>
      <div className="relative mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CORE_MODULES.map((module) => {
          const Icon = module.icon
          return (
            <article
              key={module.id}
              className="group flex min-h-[150px] flex-col rounded-xl border border-border/70 bg-surface p-4 shadow-sm transition-shadow hover:shadow-(--shadow-card)"
            >
              <div className="flex gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-warm-ivory text-midnight-navy">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-base font-semibold text-midnight-navy">{module.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-teal">{module.summary}</p>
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
      <SectionEyebrow light>Enterprise capabilities</SectionEyebrow>
      <div className="mt-3 grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(220px,1fr)] lg:items-end">
        <SectionTitle light>Enterprise capabilities for complex legal organizations</SectionTitle>
        <p className="border-l border-muted-gold/40 py-1 pl-6 text-sm leading-relaxed text-warm-ivory/75">
          Power, control, and flexibility to run a large, multi-team practice—with the security, governance, and visibility
          enterprise firms require.
        </p>
      </div>
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ENTERPRISE_CARDS.map((card) => {
          const Icon = card.icon
          return (
            <div
              key={card.title}
              className="flex gap-3 rounded-xl border border-white/12 bg-white/5 p-4 hover:bg-white/[0.07]"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 text-muted-gold">
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-semibold">{card.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-warm-ivory/70">{card.description}</p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-warm-ivory/40" aria-hidden />
            </div>
          )
        })}
      </div>
    </MarketingSection>
  )
}

export function LifecycleSection() {
  const [active, setActive] = useState(0)
  const stage = LIFECYCLE_STAGES[active]!
  const Icon = stage.icon

  return (
    <MarketingSection className="bg-warm-ivory py-16 md:py-24">
      <SectionEyebrow>/ How it works</SectionEyebrow>
      <SectionTitle>The complete matter lifecycle, in one platform</SectionTitle>
      <p className="mt-4 max-w-2xl text-sm text-slate-teal">
        From the first client inquiry to final matter closure, CounselOne connects every stage of legal practice
        management. Signed engagement agreements activate eligible matters after required conflict clearance.
      </p>

      <div className="mt-10 hidden gap-2 lg:flex lg:flex-wrap lg:items-stretch">
        {LIFECYCLE_STAGES.map((s, i) => {
          const SIcon = s.icon
          return (
            <div key={s.id} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActive(i)}
                className={cn(
                  'flex min-h-[7rem] w-[7.5rem] flex-col items-center justify-center rounded-xl border px-2 py-3 text-center text-[11px] font-medium transition-colors',
                  'highlight' in s && s.highlight ? 'border-muted-gold/50 bg-muted-gold/12' : 'border-border bg-surface',
                  active === i && 'ring-2 ring-slate-teal/35',
                )}
              >
                <SIcon className="mb-2 h-5 w-5 text-slate-teal" aria-hidden />
                {s.title}
              </button>
              {i < LIFECYCLE_STAGES.length - 1 ? <ChevronRight className="h-4 w-4 shrink-0 text-muted-gold" aria-hidden /> : null}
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

      <div className="mt-6 rounded-xl border border-border bg-surface p-5">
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

export function SecuritySection({ onBookDemo }: { onBookDemo: () => void }) {
  return (
    <MarketingSection id="security" className="bg-warm-ivory py-16 md:py-24">
      <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
        <div>
          <SectionEyebrow>Security and trust</SectionEyebrow>
          <SectionTitle>Enterprise-grade security and governance for your firm</SectionTitle>
          <p className="mt-4 text-sm leading-relaxed text-slate-teal">
            CounselOne is designed around confidentiality, controlled access and accountable legal practice management.
          </p>
          <button
            type="button"
            onClick={onBookDemo}
            className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg bg-muted-gold px-4 text-sm font-medium text-white"
          >
            Book a Demo <ArrowRight className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-hidden rounded-2xl border border-border">
          <img
            src="/marketing/sections/07-security.jpg"
            alt=""
            className="aspect-4/3 w-full object-cover"
            loading="lazy"
          />
        </div>
      </div>
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SECURITY_CARDS.map((card) => (
          <div key={card.title} className="rounded-xl border border-border bg-surface p-4 shadow-sm">
            <p className="font-display text-sm font-semibold text-midnight-navy">{card.title}</p>
            <p className="mt-2 text-xs leading-relaxed text-slate-teal">{card.description}</p>
          </div>
        ))}
      </div>
    </MarketingSection>
  )
}

export function IntegrationsFaqSection() {
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  return (
    <MarketingSection id="integrations" className="bg-white py-16 md:py-24">
      <SectionTitle>Connect the tools your firm already uses</SectionTitle>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { name: 'Google Calendar', status: 'Available when configured' },
          { name: 'Microsoft Outlook', status: 'Available when configured' },
          { name: 'Document import & export', status: 'Available' },
          { name: 'Email notifications', status: 'In pilot / invitation flows' },
        ].map((item) => (
          <div key={item.name} className="rounded-xl border border-border bg-warm-ivory/40 p-4">
            <p className="font-medium text-midnight-navy">{item.name}</p>
            <p className="mt-1 text-xs text-slate-teal">{item.status}</p>
          </div>
        ))}
      </div>

      <h2 className="mt-14 font-display text-2xl font-semibold text-midnight-navy">Frequently asked questions</h2>
      <div className="mt-6 divide-y divide-border rounded-xl border border-border">
        {FAQ_ITEMS.map((item, i) => (
          <div key={item.q}>
            <button
              type="button"
              className="flex w-full items-center justify-between px-4 py-4 text-left text-sm font-medium text-midnight-navy"
              onClick={() => setOpenFaq(openFaq === i ? null : i)}
            >
              {item.q}
              <ChevronRight className={cn('h-4 w-4 transition-transform', openFaq === i && 'rotate-90')} />
            </button>
            {openFaq === i ? <p className="px-4 pb-4 text-sm leading-relaxed text-slate-teal">{item.a}</p> : null}
          </div>
        ))}
      </div>
    </MarketingSection>
  )
}

export function FinalCtaSection({ onBookDemo }: { onBookDemo: () => void }) {
  return (
    <MarketingSection className="relative overflow-hidden bg-midnight-navy py-16 text-warm-ivory md:py-20">
      <img
        src="/marketing/architecture/columns-dark.jpg"
        alt=""
        className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[min(48%,420px)] object-cover opacity-90 lg:block"
        loading="lazy"
      />
      <div className="relative space-y-4">
        <p className="text-[11px] font-semibold tracking-[0.2em] text-muted-gold uppercase">Take the next step</p>
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl">
            <h2 className="font-display text-[clamp(1.75rem,3vw,2.65rem)] font-semibold leading-tight">
              Ready to modernize your legal practice?
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-warm-ivory/85">
              See how CounselOne can help you run a more efficient, compliant, and client-centered firm with a personalized
              demo.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onBookDemo}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-muted-gold px-6 text-sm font-medium text-white hover:bg-[#a68850]"
            >
              Book a Demo <ArrowRight className="h-4 w-4" />
            </button>
            <Link
              to="/login"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/35 px-6 text-sm font-medium text-warm-ivory hover:bg-white/10"
            >
              Log In <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </MarketingSection>
  )
}