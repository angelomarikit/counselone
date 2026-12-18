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
  const partyMap = await loadPartyClientMap(
    firmId,
    enriched.map((m) => m.id),
  )

  const withResolvedClient = enriched.map((m) => ({
    ...m,
    client_contact_id: m.client_contact_id ?? partyMap.get(m.id) ?? null,
  }))

  const clientIds = [
    ...new Set(withResolvedClient.map((m) => m.client_contact_id).filter((id): id is string => Boolean(id))),
  ]
  const contactBilling = new Map<string, { currency: string | null; hourlyRate: number | null }>()
  if (clientIds.length) {
    const { data: contactsBilling, error: billErr } = await supabase
      .from('contacts')
      .select('id, billing_currency, default_hourly_rate')
      .eq('firm_id', firmId)
      .in('id', clientIds)
    if (billErr) {
      const { data: fallback, error: fErr } = await supabase
        .from('contacts')
        .select('id, billing_currency')
        .eq('firm_id', firmId)
        .in('id', clientIds)
      if (fErr) throw fErr
      for (const c of fallback ?? []) {
        contactBilling.set(c.id, { currency: c.billing_currency, hourlyRate: null })
      }
    } else {
      for (const c of contactsBilling ?? []) {
        const rate =
          c.default_hourly_rate != null && Number(c.default_hourly_rate) > 0 ? Number(c.default_hourly_rate) : null
        contactBilling.set(c.id, { currency: c.billing_currency, hourlyRate: rate })
      }
    }
  }
  const contacts = await loadContactsMap(clientIds)

  return withResolvedClient.map((m) => {
    const contact = m.client_contact_id ? contacts.get(m.client_contact_id) : undefined
    const company = m.clientCompanyName || matterClientCompanyName(contact)
    const billing = m.client_contact_id ? contactBilling.get(m.client_contact_id) : undefined
    const clientCurrency = billing?.currency ?? null
    return {
      id: m.id,
      reference_number: m.reference_number,
      title: m.title,
      client_contact_id: m.client_contact_id,
      billing_currency: m.billing_currency,
      client_currency: clientCurrency,
      client_default_hourly_rate: billing?.hourlyRate ?? null,
      clientCompanyName: company,
      client_name: company || null,
    }
  })
}

export type MatterClientBillingDefaults = {
  clientContactId: string | null
  defaultHourlyRate: number | null
  billingCurrency: string | null
  matterBillingCurrency: string | null
}

type MatterBillingDefaultsRow = {
  client_contact_id: string | null
  default_hourly_rate: number | null
  billing_currency: string | null
  matter_billing_currency: string | null
}

function mapMatterBillingDefaultsRow(row: MatterBillingDefaultsRow | null | undefined): MatterClientBillingDefaults {
  if (!row) {
    return { clientContactId: null, defaultHourlyRate: null, billingCurrency: null, matterBillingCurrency: null }
  }
  const rate =
    row.default_hourly_rate != null && Number(row.default_hourly_rate) > 0 ? Number(row.default_hourly_rate) : null
  const billingCurrency =
    row.billing_currency === 'USD' || row.billing_currency === 'PHP' ? row.billing_currency : null
  return {
    clientContactId: row.client_contact_id,
    defaultHourlyRate: rate,
    billingCurrency,
    matterBillingCurrency: row.matter_billing_currency,
  }
}

/** Resolves matter → client (primary contact or first client party) and contacts.default_hourly_rate / billing_currency. */
export async function fetchMatterClientBillingDefaults(
  firmId: string,
  matterId: string,
): Promise<MatterClientBillingDefaults> {
  const { data, error } = await supabase.rpc('get_matter_client_billing_defaults', {
    p_firm_id: firmId,
    p_matter_id: matterId,
  })
  if (error) {
    if (
      error.message.includes('get_matter_client_billing_defaults') ||
      error.message.includes('default_hourly_rate') ||
      error.code === 'PGRST202'
    ) {
      return fetchMatterClientBillingDefaultsFallback(firmId, matterId)
    }
    throw error
  }
  const row = (Array.isArray(data) ? data[0] : data) as MatterBillingDefaultsRow | undefined
  return mapMatterBillingDefaultsRow(row)
}

async function fetchMatterClientBillingDefaultsFallback(
  firmId: string,
  matterId: string,
): Promise<MatterClientBillingDefaults> {
  const { data: matter, error: mErr } = await supabase
    .from('matters')
    .select('id, client_contact_id, billing_currency')
    .eq('firm_id', firmId)
    .eq('id', matterId)
    .maybeSingle()
  if (mErr) throw mErr
  if (!matter) {
    return { clientContactId: null, defaultHourlyRate: null, billingCurrency: null, matterBillingCurrency: null }
  }

  let clientContactId = matter.client_contact_id
  if (!clientContactId) {
    const partyMap = await loadPartyClientMap(firmId, [matterId])
    clientContactId = partyMap.get(matterId) ?? null
  }

  if (!clientContactId) {
    return {
      clientContactId: null,
      defaultHourlyRate: null,
      billingCurrency: null,
      matterBillingCurrency: matter.billing_currency,
    }
  }

  const { data: contact, error: cErr } = await supabase
    .from('contacts')
    .select('default_hourly_rate, billing_currency')
    .eq('firm_id', firmId)
    .eq('id', clientContactId)
    .maybeSingle()
  if (cErr) throw cErr

  return mapMatterBillingDefaultsRow({
    client_contact_id: clientContactId,
    default_hourly_rate: contact?.default_hourly_rate ?? null,
    billing_currency: contact?.billing_currency ?? null,
    matter_billing_currency: matter.billing_currency,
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