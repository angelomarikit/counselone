/** Global display: Matter Number — Matter Title — Company Name */

export const MATTER_LABEL_SEPARATOR = ' — '

export type MatterClientContact = {
  kind?: string | null
  display_name?: string | null
  organization_name?: string | null
}

export type MatterLabelFields = {
  reference_number: string
  title: string
  clientCompanyName?: string | null
}

export type MatterOption = MatterLabelFields & {
  id: string
  client_contact_id?: string | null
  /** All client contact IDs (primary + client parties) for billing filters. */
  client_contact_ids?: string[]
  billing_currency?: string | null
  client_currency?: string | null
  client_default_hourly_rate?: number | null
  client_name?: string | null
}

/**
 * Company name for labeling: organization → organization_name (fallback display_name);
 * individual → display_name (full name).
 */
export function matterClientCompanyName(contact: MatterClientContact | null | undefined): string {
  if (!contact) return ''
  const display = (contact.display_name ?? '').trim()
  if ((contact.kind ?? '').toLowerCase() === 'organization') {
    return (contact.organization_name ?? '').trim() || display
  }
  return display
}

/** Format without mutating stored title / reference_number. Skips empty segments and duplicate adjacent parts. */
export function formatMatterLabel(matter: MatterLabelFields): string {
  const number = (matter.reference_number ?? '').trim()
  const title = (matter.title ?? '').trim()
  let company = (matter.clientCompanyName ?? '').trim()

  const parts: string[] = []
  if (number) parts.push(number)
  if (title && title !== number) parts.push(title)
  if (company && company !== title && company !== number) parts.push(company)

  return parts.join(MATTER_LABEL_SEPARATOR) || '—'
}

export function matterLabelSearchBlob(matter: MatterLabelFields): string {
  return [matter.reference_number, matter.title, matter.clientCompanyName, formatMatterLabel(matter)]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}

export function matterMatchesSearch(matter: MatterLabelFields, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return matterLabelSearchBlob(matter).includes(q)
}

export function filterMattersBySearch<T extends MatterLabelFields>(matters: T[], query: string): T[] {
  if (!query.trim()) return matters
  return matters.filter((m) => matterMatchesSearch(m, query))
}

export function formatMatterBrief(
  matter: { reference_number: string; title: string; clientCompanyName?: string | null } | null | undefined,
): string {
  if (!matter) return '—'
  return formatMatterLabel(matter)
}