import { Building2, Lock, Scale } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'

const FEATURES = [
  {
    icon: Scale,
    title: 'Matter-centric workspace',
    description: 'One authorized workspace for matters, documents and financial operations.',
  },
  {
    icon: Building2,
    title: 'Multi-tenant by design',
    description: 'Firm isolation with row-level security and role-based permissions.',
  },
  {
    icon: Lock,
    title: 'Audit-ready foundation',
    description: 'Append-only audit history and role-based workspace access.',
  },
] as const

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div className="min-h-screen bg-warm-ivory">
      <div className="grid min-h-screen lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <section className="relative hidden overflow-hidden border-r border-[#1a3344] bg-midnight-navy text-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-14">
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.35]"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)',
              backgroundSize: '48px 48px',
            }}
            aria-hidden
          />
          <div
            className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-muted-gold/10 blur-3xl"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute bottom-0 left-0 h-64 w-full bg-gradient-to-t from-black/20 to-transparent"
            aria-hidden
          />

          <BrandHeader variant="dark" />

          <ContentBlock>
            <h2 className="max-w-lg text-3xl leading-snug font-semibold tracking-tight text-white xl:text-4xl">
              Legal practice management built for serious firms.
            </h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-white/65">
              CounselOne unifies matters, billing, documents and governance in one enterprise
              workspace — with tenant isolation and permissions enforced from day one.
            </p>
            <ul className="mt-10 space-y-5">
              {FEATURES.map(({ icon: Icon, title: featureTitle, description }) => (
                <li key={featureTitle} className="flex gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-muted-gold">
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-white">{featureTitle}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-white/55">{description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </ContentBlock>

          <p className="relative text-xs text-white/40">Secure workspace · Sign-in only during pilot</p>
        </section>

        <section className="flex min-h-screen flex-col justify-center px-5 py-10 sm:px-10 lg:px-12 xl:px-16">
          <BrandHeader className="mb-8 lg:hidden" variant="light" />

          <UpdateFormCard title={title} subtitle={subtitle} footer={footer}>
            {children}
          </UpdateFormCard>
        </section>
      </div>
    </div>
  )
}

function BrandHeader({
  className,
  variant = 'light',
}: {
  className?: string
  variant?: 'light' | 'dark'
}) {
  const onDark = variant === 'dark'
  return (
    <Link to="/login" className={`relative inline-flex flex-col gap-1 ${className ?? ''}`}>
      <span className="font-display text-2xl font-semibold tracking-tight lg:text-3xl">
        <span className={onDark ? 'text-white' : 'text-midnight-navy'}>Counsel</span>
        <span className="text-muted-gold">One</span>
      </span>
      <span
        className={`text-[10px] font-medium tracking-[0.2em] uppercase ${onDark ? 'text-white/45' : 'text-muted'}`}
      >
        Legal workspace
      </span>
    </Link>
  )
}

function ContentBlock({ children }: { children: ReactNode }) {
  return <div className="relative mt-16 max-w-xl">{children}</div>
}

function UpdateFormCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div className="mx-auto w-full max-w-[420px]">
      <div className="rounded-xl border border-border bg-surface p-6 shadow-(--shadow-auth) sm:p-8">
        <div className="mb-6 border-b border-border pb-6">
          <p className="text-xs font-medium tracking-wide text-slate-teal uppercase">Welcome back</p>
          <h1 className="mt-1 text-2xl font-semibold text-midnight-navy">{title}</h1>
          {subtitle ? <p className="mt-2 text-sm leading-relaxed text-muted">{subtitle}</p> : null}
        </div>
        {children}
      </div>
      {footer ? <div className="mt-6 text-center text-sm text-muted">{footer}</div> : null}
      <p className="mt-8 text-center text-[11px] leading-relaxed text-muted">
        Encrypted sign-in · Data scoped to your firm workspace
      </p>
    </div>
  )
}