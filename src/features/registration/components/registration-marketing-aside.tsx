import { Building2, Calendar, Sparkles } from 'lucide-react'

type AsideProps = {
  step: 1 | 2
}

const STEP_COPY = {
  1: {
    headline: 'Start your 15-day free trial',
    description:
      "Set up your firm's workspace, invite your team and explore how CounselOne can help streamline your legal operations.",
    benefits: [
      { icon: Calendar, text: 'Explore CounselOne for 15 days.' },
      { icon: Building2, text: 'Set up your own firm workspace.' },
      { icon: Sparkles, text: 'Choose the plan that fits your firm.' },
    ],
  },
  2: {
    headline: 'Choose the plan that fits your firm',
    description:
      'Select the CounselOne package and additional capabilities your firm needs. Your free trial allows you to explore eligible features before activating a paid subscription.',
    benefits: [
      { icon: Calendar, text: '15-day free trial.' },
      { icon: Sparkles, text: 'Flexible plan configuration.' },
      { icon: Building2, text: 'Dedicated firm workspace.' },
    ],
  },
} as const

/** Centered onboarding hero above registration steps. */
export function RegistrationMarketingAside({ step }: AsideProps) {
  const copy = STEP_COPY[step]

  return (
    <div className="relative overflow-hidden border-b border-midnight-navy/40 bg-midnight-navy px-6 py-10 text-center text-warm-ivory sm:px-8 sm:py-12">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.12]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(184,154,98,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(184,154,98,0.35) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -top-20 right-0 h-64 w-64 rounded-full bg-muted-gold/20 blur-3xl"
        aria-hidden
      />
      <p className="relative flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-gold">
        <span className="h-px w-8 bg-muted-gold" aria-hidden />
        Free trial onboarding
        <span className="h-px w-8 bg-muted-gold" aria-hidden />
      </p>
      <h2 className="relative font-display mx-auto mt-5 max-w-3xl text-3xl leading-tight text-white sm:text-[2rem]">
        {copy.headline}
      </h2>
      <p className="relative mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-warm-ivory/85 sm:text-base">
        {copy.description}
      </p>
      <ul className="relative mx-auto mt-8 flex max-w-4xl flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center sm:gap-4">
        {copy.benefits.map((item) => (
          <li
            key={item.text}
            className="flex items-center justify-center gap-3 rounded-xl border border-white/12 bg-white/8 px-4 py-3 text-left text-sm text-warm-ivory backdrop-blur-sm sm:justify-start"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted-gold text-midnight-navy">
              <item.icon className="h-4 w-4" aria-hidden />
            </span>
            <span className="font-medium">{item.text}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}