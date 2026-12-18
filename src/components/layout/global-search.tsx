import { useCallback, useEffect, useRef, useState } from 'react'
import { FileText, Gavel, Search, User, X } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useFirm } from '@/features/firms/firm-provider'
import { enrichMatterRowsWithClientCompany } from '@/features/matters/matter-options'
import { formatMatterLabel } from '@/lib/matter-label'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

type SearchHit =
  | { type: 'matter'; id: string; label: string; meta?: string }
  | { type: 'contact'; id: string; label: string; meta?: string }
  | { type: 'document'; id: string; label: string; meta?: string; matterId: string | null }

type MatterSearchRow = {
  id: string
  reference_number: string
  title: string
  docket_number: string | null
  client_contact_id: string | null
}

export function GlobalSearch({ firmId, className }: { firmId: string; className?: string }) {
  const navigate = useNavigate()
  const { hasPermission } = useFirm()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [hits, setHits] = useState<SearchHit[]>([])
  const [error, setError] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const canSearch =
    hasPermission('matter.read') || hasPermission('contact.read') || hasPermission('document.read')

  const runSearch = useCallback(
    async (raw: string) => {
      const q = raw.trim()
      if (q.length < 2) {
        setHits([])
        setError(null)
        return
      }
      setBusy(true)
      setError(null)
      const next: SearchHit[] = []
      const escaped = q.replace(/[%_]/g, '')
      const like = `%${escaped}%`

      try {
        if (hasPermission('matter.read')) {
          const [byTitle, byRef, byDocket, byClientName, byClientOrg] = await Promise.all([
            supabase
              .from('matters')
              .select('id, reference_number, title, docket_number, client_contact_id')
              .eq('firm_id', firmId)
              .ilike('title', like)
              .limit(5),
            supabase
              .from('matters')
              .select('id, reference_number, title, docket_number, client_contact_id')
              .eq('firm_id', firmId)
              .ilike('reference_number', like)
              .limit(5),
            supabase
              .from('matters')
              .select('id, reference_number, title, docket_number, client_contact_id')
              .eq('firm_id', firmId)
              .ilike('docket_number', like)
              .limit(5),
            supabase
              .from('contacts')
              .select('id')
              .eq('firm_id', firmId)
              .is('archived_at', null)
              .ilike('display_name', like)
              .limit(8),
            supabase
              .from('contacts')
              .select('id')
              .eq('firm_id', firmId)
              .is('archived_at', null)
              .ilike('organization_name', like)
              .limit(8),
          ])
          const mErr =
            byTitle.error ?? byRef.error ?? byDocket.error ?? byClientName.error ?? byClientOrg.error
          if (mErr) throw mErr

          const contactHitIds = [
            ...new Set([...(byClientName.data ?? []), ...(byClientOrg.data ?? [])].map((c) => c.id)),
          ]
          let byClientMatter: MatterSearchRow[] = []
          if (contactHitIds.length) {
            const { data: clientMatters, error: cmErr } = await supabase
              .from('matters')
              .select('id, reference_number, title, docket_number, client_contact_id')
              .eq('firm_id', firmId)
              .in('client_contact_id', contactHitIds)
              .limit(8)
            if (cmErr) throw cmErr
            byClientMatter = (clientMatters ?? []) as MatterSearchRow[]
          }

          const rawMatters = [
            ...(byTitle.data ?? []),
            ...(byRef.data ?? []),
            ...(byDocket.data ?? []),
            ...byClientMatter,
          ] as MatterSearchRow[]
          const uniqueMatters: MatterSearchRow[] = []
          const seenMatter = new Set<string>()
          for (const row of rawMatters) {
            if (seenMatter.has(row.id)) continue
            seenMatter.add(row.id)
            uniqueMatters.push(row)
          }

          const enriched = uniqueMatters.length
            ? await enrichMatterRowsWithClientCompany(firmId, uniqueMatters)
            : []

          const seen = new Set<string>()
          for (const row of enriched) {
            if (seen.has(row.id)) continue
            seen.add(row.id)
            const label = formatMatterLabel(row)
            const docket = uniqueMatters.find((m) => m.id === row.id)?.docket_number
            next.push({
              type: 'matter',
              id: row.id,
              label,
              meta: docket?.trim() ? `Docket ${docket}` : undefined,
            })
            if (seen.size >= 8) break
          }
        }

        if (hasPermission('contact.read')) {
          const [byName, byEmail] = await Promise.all([
            supabase
              .from('contacts')
              .select('id, display_name, email')
              .eq('firm_id', firmId)
              .is('archived_at', null)
              .ilike('display_name', like)
              .limit(4),
            supabase
              .from('contacts')
              .select('id, display_name, email')
              .eq('firm_id', firmId)
              .is('archived_at', null)
              .ilike('email', like)
              .limit(4),
          ])
          const cErr = byName.error ?? byEmail.error
          if (cErr) throw cErr
          const seenC = new Set<string>()
          for (const c of [...(byName.data ?? []), ...(byEmail.data ?? [])]) {
            if (seenC.has(c.id)) continue
            seenC.add(c.id)
            next.push({
              type: 'contact',
              id: c.id,
              label: c.display_name,
              meta: c.email ?? undefined,
            })
            if (seenC.size >= 6) break
          }
        }

        if (hasPermission('document.read')) {
          const { data: docs, error: dErr } = await supabase.rpc('search_documents', {
            p_firm_id: firmId,
            p_query: q,
            p_limit: 8,
          })
          if (dErr) throw dErr
          for (const d of docs ?? []) {
            next.push({
              type: 'document',
              id: d.document_id,
              label: d.title,
              matterId: d.matter_id,
              meta: d.matter_id ? 'Document' : undefined,
            })
          }
        }

        setHits(next)
        if (!next.length) setError('No matches in your authorized scope.')
      } catch (e) {
        setHits([])
        setError(e instanceof Error ? e.message : 'Search failed')
      } finally {
        setBusy(false)
      }
    },
    [firmId, hasPermission],
  )

  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => void runSearch(query), 280)
    return () => window.clearTimeout(t)
  }, [query, open, runSearch])

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setOpen(false)
      inputRef.current?.blur()
    }
    if (e.key === 'Enter') void runSearch(query)
  }

  const go = (hit: SearchHit) => {
    setOpen(false)
    setQuery('')
    if (hit.type === 'matter') navigate(`/app/${firmId}/matters/${hit.id}/overview`)
    else if (hit.type === 'contact') navigate(`/app/${firmId}/contacts`)
    else navigate(`/app/${firmId}/documents`)
  }

  if (!canSearch) {
    return (
      <div
        className={cn(
          'flex h-10 items-center gap-2 rounded-full border border-border/80 bg-surface/80 px-3 text-sm text-muted',
          className,
        )}
        title="No search permissions"
      >
        <Search className="h-4 w-4 shrink-0 text-slate-teal" aria-hidden />
        <span className="truncate">Search unavailable</span>
      </div>
    )
  }

  const grouped = {
    matter: hits.filter((h) => h.type === 'matter'),
    contact: hits.filter((h) => h.type === 'contact'),
    document: hits.filter((h) => h.type === 'document'),
  }

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <label className="sr-only" htmlFor="global-search-input">
        Search matters, contacts, and documents
      </label>
      <div
        className={cn(
          'flex h-10 w-full items-center gap-2 rounded-full border border-border/80 bg-surface px-3 shadow-sm transition-shadow',
          open && 'ring-2 ring-muted-gold/35',
        )}
      >
        <Search className="h-4 w-4 shrink-0 text-slate-teal" aria-hidden />
        <input
          ref={inputRef}
          id="global-search-input"
          type="search"
          autoComplete="off"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Search matters, contacts, documents…"
          className="min-w-0 flex-1 bg-transparent text-sm leading-none text-midnight-navy outline-none placeholder:text-muted/90"
        />
        {query ? (
          <button
            type="button"
            className="rounded-full p-1 text-muted hover:bg-warm-ivory hover:text-midnight-navy"
            onClick={() => {
              setQuery('')
              setHits([])
              setError(null)
              inputRef.current?.focus()
            }}
            aria-label="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {open && (query.trim().length >= 2 || hits.length > 0 || error) ? (
        <div className="absolute top-[calc(100%+0.5rem)] right-0 z-50 w-full min-w-[18rem] max-h-[min(24rem,70vh)] overflow-y-auto rounded-xl border border-border/80 bg-surface py-2 shadow-(--shadow-elevated)">
          {busy ? <p className="px-3 py-2 text-sm text-muted">Searching…</p> : null}
          {error && !busy ? <p className="px-3 py-2 text-sm text-muted">{error}</p> : null}
          {!busy && grouped.matter.length ? (
            <Section title="Matters" icon={Gavel}>
              {grouped.matter.map((h) => (
                <HitButton key={h.id} hit={h} onSelect={() => go(h)} />
              ))}
            </Section>
          ) : null}
          {!busy && grouped.contact.length ? (
            <Section title="Contacts" icon={User}>
              {grouped.contact.map((h) => (
                <HitButton key={h.id} hit={h} onSelect={() => go(h)} />
              ))}
            </Section>
          ) : null}
          {!busy && grouped.document.length ? (
            <Section title="Documents" icon={FileText}>
              {grouped.document.map((h) => (
                <HitButton key={h.id} hit={h} onSelect={() => go(h)} />
              ))}
            </Section>
          ) : null}
          {!busy && query.trim().length >= 2 && hits.length === 0 && !error ? (
            <p className="px-3 py-2 text-sm text-muted">Type at least 2 characters to search.</p>
          ) : null}
          <div className="border-t border-border/60 px-3 pt-2 text-xs text-muted">
            <Link to={`/app/${firmId}/documents`} className="text-slate-teal hover:underline" onClick={() => setOpen(false)}>
              Open document library
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function Section({
  title,
  icon: Icon,
  children,
}: {
  title: string
  icon: typeof Search
  children: React.ReactNode
}) {
  return (
    <div className="px-2 pb-1">
      <p className="flex items-center gap-1.5 px-1 py-1 text-[10px] font-bold tracking-wider text-muted uppercase">
        <Icon className="h-3 w-3" />
        {title}
      </p>
      {children}
    </div>
  )
}

function HitButton({ hit, onSelect }: { hit: SearchHit; onSelect: () => void }) {
  return (
    <button
      type="button"
      className="flex w-full flex-col items-start rounded-lg px-2 py-2 text-left text-sm hover:bg-warm-ivory"
      onClick={onSelect}
    >
      <span className="font-medium text-midnight-navy">{hit.label}</span>
      {hit.meta ? <span className="text-xs text-muted">{hit.meta}</span> : null}
    </button>
  )
}