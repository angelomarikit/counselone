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

/** Every client party contact on each matter (for billing client filter). */
async function loadAllPartyClientIdsMap(firmId: string, matterIds: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>()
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
    const list = map.get(row.matter_id) ?? []
    if (!list.includes(row.contact_id)) list.push(row.contact_id)
    map.set(row.matter_id, list)
  }
  return map
}

export function matterMatchesClientContact(matter: MatterOption, clientContactId: string): boolean {
  if (!clientContactId) return true
  if (matter.client_contact_id === clientContactId) return true
  return (matter.client_contact_ids ?? []).includes(clientContactId)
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
  const matterIds = enriched.map((m) => m.id)
  const partyMap = await loadPartyClientMap(firmId, matterIds)
  const allPartyIdsMap = await loadAllPartyClientIdsMap(firmId, matterIds)

  const withResolvedClient = enriched.map((m) => {
    const partyIds = allPartyIdsMap.get(m.id) ?? []
    const resolvedPrimary = m.client_contact_id ?? partyMap.get(m.id) ?? null
    const clientContactIds = [...new Set([resolvedPrimary, m.client_contact_id, ...partyIds].filter(Boolean))] as string[]
    return {
      ...m,
      client_contact_id: resolvedPrimary,
      client_contact_ids: clientContactIds,
    }
  })

  const clientIds = [
    ...new Set(withResolvedClient.flatMap((m) => m.client_contact_ids ?? [])),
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
  const hourlyFromAnyLinked =
      (m.client_contact_ids ?? [])
        .map((id) => contactBilling.get(id)?.hourlyRate)
        .find((r) => r != null && r > 0) ?? billing?.hourlyRate ?? null
    return {
      id: m.id,
      reference_number: m.reference_number,
      title: m.title,
      client_contact_id: m.client_contact_id,
      client_contact_ids: m.client_contact_ids,
      billing_currency: m.billing_currency,
      client_currency: clientCurrency,
      client_default_hourly_rate: hourlyFromAnyLinked,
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

async function loadContactsBillingBatch(
  firmId: string,
  contactIds: string[],
): Promise<Map<string, { rate: number | null; currency: string | null }>> {
  const map = new Map<string, { rate: number | null; currency: string | null }>()
  if (!contactIds.length) return map
  const { data, error } = await supabase
    .from('contacts')
    .select('id, default_hourly_rate, billing_currency')
    .eq('firm_id', firmId)
    .in('id', contactIds)
  if (error) {
    if (error.message.includes('default_hourly_rate')) {
      throw new Error(
        'Database column contacts.default_hourly_rate is missing. Apply migration 20261218160000_client_hourly_rate_time_billing.sql on Supabase.',
      )
    }
    throw error
  }
  for (const c of data ?? []) {
    const rate = c.default_hourly_rate != null && Number(c.default_hourly_rate) > 0 ? Number(c.default_hourly_rate) : null
    map.set(c.id, { rate, currency: c.billing_currency })
  }
  return map
}

async function resolveMatterClientBillingFromContacts(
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

  const partyFirst = await loadPartyClientMap(firmId, [matterId])
  const allParties = await loadAllPartyClientIdsMap(firmId, [matterId])
  const partyIds = allParties.get(matterId) ?? []
  const primaryClient = matter.client_contact_id ?? partyFirst.get(matterId) ?? partyIds[0] ?? null

  const scanOrder = [...new Set([matter.client_contact_id, primaryClient, ...partyIds].filter(Boolean))] as string[]
  if (!scanOrder.length) {
    return {
      clientContactId: null,
      defaultHourlyRate: null,
      billingCurrency: null,
      matterBillingCurrency: matter.billing_currency,
    }
  }

  const billingByContact = await loadContactsBillingBatch(firmId, scanOrder)
  let defaultHourlyRate: number | null = null
  let billingCurrency: string | null = null
  for (const id of scanOrder) {
    const row = billingByContact.get(id)
    if (row?.rate != null && row.rate > 0) {
      defaultHourlyRate = row.rate
      billingCurrency = row.currency
      break
    }
  }

  if (defaultHourlyRate == null) {
    const { data: auth } = await supabase.auth.getUser()
    if (auth.user) {
      const { data: resolved, error: rErr } = await supabase.rpc('resolve_billing_rate', {
        p_firm_id: firmId,
        p_user_id: auth.user.id,
        p_matter_id: matterId,
      })
      if (!rErr && resolved) {
        const rr = (Array.isArray(resolved) ? resolved[0] : resolved) as {
          rate_per_hour?: number
          currency?: string
        }
        if (rr?.rate_per_hour != null && Number(rr.rate_per_hour) > 0) {
          defaultHourlyRate = Number(rr.rate_per_hour)
          billingCurrency = rr.currency ?? billingCurrency
        }
      }
    }
  }

  const cur =
    billingCurrency === 'USD' || billingCurrency === 'PHP'
      ? billingCurrency
      : matter.billing_currency === 'USD' || matter.billing_currency === 'PHP'
        ? matter.billing_currency
        : null

  return {
    clientContactId: primaryClient,
    defaultHourlyRate,
    billingCurrency: cur,
    matterBillingCurrency: matter.billing_currency,
  }
}

/** Resolves matter → client and contacts.default_hourly_rate (all linked client parties). */
export async function fetchMatterClientBillingDefaults(
  firmId: string,
  matterId: string,
): Promise<MatterClientBillingDefaults> {
  try {
    const { data, error } = await supabase.rpc('get_matter_client_billing_defaults', {
      p_firm_id: firmId,
      p_matter_id: matterId,
    })
    if (!error) {
      const row = (Array.isArray(data) ? data[0] : data) as MatterBillingDefaultsRow | undefined
      const mapped = mapMatterBillingDefaultsRow(row)
      if (mapped.defaultHourlyRate != null && mapped.defaultHourlyRate > 0) return mapped
      if (mapped.clientContactId) {
        const enriched = await resolveMatterClientBillingFromContacts(firmId, matterId)
        return {
          ...mapped,
          defaultHourlyRate: enriched.defaultHourlyRate ?? mapped.defaultHourlyRate,
          billingCurrency: enriched.billingCurrency ?? mapped.billingCurrency,
        }
      }
      if (mapped.clientContactId || mapped.defaultHourlyRate != null) return mapped
    }
  } catch {
    /* use direct resolution */
  }
  return resolveMatterClientBillingFromContacts(firmId, matterId)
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