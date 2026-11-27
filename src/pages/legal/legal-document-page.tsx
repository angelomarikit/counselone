import { Link } from 'react-router-dom'

type Section = {
  title: string
  paragraphs: readonly string[]
  list?: boolean
  listFrom?: number
  listUntil?: number
}

function renderSection(section: Section) {
  const { paragraphs, list, listFrom = 0, listUntil = paragraphs.length } = section
  const lead = listFrom > 0 ? paragraphs.slice(0, listFrom) : []
  const items = list || listFrom > 0 ? paragraphs.slice(listFrom, listUntil) : []
  const tail = listUntil < paragraphs.length ? paragraphs.slice(listUntil) : []

  return (
    <section key={section.title} className="space-y-3">
      <h2 className="font-display text-lg font-semibold text-midnight-navy">{section.title}</h2>
      {lead.map((p) => (
        <p key={p.slice(0, 40)} className="text-sm leading-relaxed text-midnight-navy/90">
          {p}
        </p>
      ))}
      {items.length ? (
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-midnight-navy/90">
          {items.map((p) => (
            <li key={p.slice(0, 48)}>{p}</li>
          ))}
        </ul>
      ) : null}
      {tail.map((p) => (
        <p key={p.slice(0, 40)} className="text-sm leading-relaxed text-midnight-navy/90">
          {p}
        </p>
      ))}
    </section>
  )
}

export function LegalDocumentPage({
  title,
  lastUpdated,
  sections,
  sibling,
}: {
  title: string
  lastUpdated: string
  sections: readonly Section[]
  sibling: { href: string; label: string }
}) {
  return (
    <div className="min-h-screen bg-warm-ivory">
      <header className="border-b border-border/80 bg-surface">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <CounselOneBrandLink />
          <div className="flex items-center gap-4 text-sm">
            <Link to={sibling.href} className="text-slate-teal hover:underline">
              {sibling.label}
            </Link>
            <Link to="/login" className="font-medium text-midnight-navy hover:text-slate-teal">
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <p className="text-xs font-medium uppercase tracking-wider text-slate-teal">CounselOne</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-midnight-navy">{title}</h1>
        <p className="mt-2 text-sm text-muted">Last updated: {lastUpdated}</p>

        <div className="mt-10 space-y-10">{sections.map((s) => renderSection(s))}</div>
      </main>
    </div>
  )
}

function CounselOneBrandLink() {
  return (
    <Link to="/login" className="relative inline-flex flex-col gap-1">
      <span className="font-display text-2xl font-semibold tracking-tight">
        <span className="text-midnight-navy">Counsel</span>
        <span className="text-muted-gold">One</span>
      </span>
      <span className="text-[10px] font-medium tracking-[0.2em] text-muted uppercase">Legal workspace</span>
    </Link>
  )
}