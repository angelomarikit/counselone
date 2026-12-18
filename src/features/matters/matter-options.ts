import { matterClientCompanyName, type MatterClientContact, type MatterOption } from '@/lib/matter-label'
import { supabase } from '@/lib/supabase'

type MatterRow = {
  id: string
  reference_number: string
  title: string
  client_contact_id: string | null
  billing_currency?: string | null
}

async function loadContactsMap(contactIds: string[]): Promise<Map<string, MatterClientContact>> {
  const map = new Map<string, MatterClientContact>()
  if (!contactIds.length) return map
  const { data, error } = await supabase
    .from('contacts')
    .select('id, kind, display_name, organization_name')
    .in('id', contactIds)
  if (error) throw error
  for (const c of data ?? []) {
    map.set(c.id, c)
  }
  return map
}

/** Primary client on matter when client_contact_id is null (first client party). */
async function loadPartyClientMap(firmId: string, matterIds: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  if (!matterIds.length) return map
  const { data, error } = await supabase
    .from('matter_parties')
    .select('matter_id, contact_id, created_at')
    .eq('firm_id', firmId)
    .eq('party_role', 'client')
    .in('matter_id', matterIds)
    .order('created_at', { ascending: true })
  if (error) throw error
  for (const row of data ?? []) {
    if (!map.has(row.matter_id)) map.set(row.matter_id, row.contact_id)
  }
  return map
}

export async function enrichMatterRowsWithClientCompany<T extends MatterRow>(
  firmId: string,
  rows: T[],
): Promise<(T & { clientCompanyName: string })[]> {
  if (!rows.length) return []

  const directClientIds = [...new Set(rows.map((r) => r.client_contact_id).filter((id): id is string => Boolean(id)))]
  const missingPrimary = rows.filter((r) => !r.client_contact_id).map((r) => r.id)
  const partyMap = await loadPartyClientMap(firmId, missingPrimary)
  const partyContactIds = [...new Set([...partyMap.values()])]
  const allContactIds = [...new Set([...directClientIds, ...partyContactIds])]
  const contacts = await loadContactsMap(allContactIds)

  return rows.map((row) => {
    const contactId = row.client_contact_id ?? partyMap.get(row.id) ?? null
    const clientCompanyName = contactId ? matterClientCompanyName(contacts.get(contactId)) : ''
    return { ...row, clientCompanyName }
  })
}

export async function fetchMatterOptions(firmId: string, limit = 300): Promise<MatterOption[]> {
  const { data, error } = await supabase
    .from('matters')
    .select('id, reference_number, title, client_contact_id, billing_currency')
    .eq('firm_id', firmId)
    .is('archived_at', null)
    .order('reference_number', { ascending: false })
    .limit(limit)
  if (error) throw error
  const enriched = await enrichMatterRowsWithClientCompany(firmId, (data ?? []) as MatterRow[])

  const clientIds = [...new Set(enriched.map((m) => m.client_contact_id).filter((id): id is string => Boolean(id)))]
  const contactBilling = new Map<string, string | null>()
  if (clientIds.length) {
    const { data: contactsBilling, error: billErr } = await supabase
      .from('contacts')
      .select('id, billing_currency')
      .in('id', clientIds)
    if (billErr) throw billErr
    for (const c of contactsBilling ?? []) contactBilling.set(c.id, c.billing_currency)
  }
  const contacts = await loadContactsMap(clientIds)

  return enriched.map((m) => {
    const contact = m.client_contact_id ? contacts.get(m.client_contact_id) : undefined
    const company = m.clientCompanyName || matterClientCompanyName(contact)
    const clientCurrency = m.client_contact_id ? (contactBilling.get(m.client_contact_id) ?? null) : null
    return {
      id: m.id,
      reference_number: m.reference_number,
      title: m.title,
      client_contact_id: m.client_contact_id,
      billing_currency: m.billing_currency,
      client_currency: clientCurrency,
      clientCompanyName: company,
      client_name: company || null,
    }
  })
}

export type MatterBrief = { reference_number: string; title: string; clientCompanyName: string }

export async function buildMatterBriefMap(
  firmId: string,
  matterIds: string[],
): Promise<Map<string, MatterBrief>> {
  const map = new Map<string, MatterBrief>()
  const ids = [...new Set(matterIds)]
  if (!ids.length) return map
  const { data, error } = await supabase
    .from('matters')
    .select('id, reference_number, title, client_contact_id')
    .eq('firm_id', firmId)
    .in('id', ids)
  if (error) throw error
  const enriched = await enrichMatterRowsWithClientCompany(firmId, (data ?? []) as MatterRow[])
  for (const m of enriched) {
    map.set(m.id, {
      reference_number: m.reference_number,
      title: m.title,
      clientCompanyName: m.clientCompanyName,
    })
  }
  return map
}

export async function hydrateMatterBriefs<T extends { matter_id: string }>(
  firmId: string,
  rows: T[],
): Promise<(T & { matters: { reference_number: string; title: string; clientCompanyName: string } | null })[]> {
  const ids = [...new Set(rows.map((r) => r.matter_id))]
  if (!ids.length) return rows.map((r) => ({ ...r, matters: null }))

  const { data, error } = await supabase
    .from('matters')
    .select('id, reference_number, title, client_contact_id')
    .eq('firm_id', firmId)
    .in('id', ids)
  if (error) throw error
  const enriched = await enrichMatterRowsWithClientCompany(firmId, (data ?? []) as MatterRow[])
  const map = new Map(enriched.map((m) => [m.id, m]))

  return rows.map((r) => {
    const m = map.get(r.matter_id)
    return {
      ...r,
      matters: m
        ? { reference_number: m.reference_number, title: m.title, clientCompanyName: m.clientCompanyName }
        : null,
    }
  })
}