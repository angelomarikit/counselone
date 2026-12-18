import { matterClientCompanyName } from '@/lib/matter-label'
import { supabase } from '@/lib/supabase'

export type BillingClientOption = { id: string; name: string }

function contactLabel(c: {
  kind?: string | null
  display_name?: string | null
  organization_name?: string | null
}): string {
  return matterClientCompanyName(c) || c.display_name?.trim() || 'Client'
}

/** Clients for billing filters: is_client contacts plus anyone linked on a matter. */
export async function fetchBillingClientOptions(firmId: string): Promise<BillingClientOption[]> {
  const map = new Map<string, string>()

  const { data: clientContacts, error: clientErr } = await supabase
    .from('contacts')
    .select('id, kind, display_name, organization_name')
    .eq('firm_id', firmId)
    .is('archived_at', null)
    .eq('is_client', true)
    .order('display_name')
  if (clientErr) throw clientErr
  for (const c of clientContacts ?? []) map.set(c.id, contactLabel(c))

  const { data: matterLinks, error: mErr } = await supabase
    .from('matters')
    .select('client_contact_id')
    .eq('firm_id', firmId)
    .is('archived_at', null)
    .not('client_contact_id', 'is', null)
  if (mErr) throw mErr

  const { data: parties, error: pErr } = await supabase
    .from('matter_parties')
    .select('contact_id')
    .eq('firm_id', firmId)
    .eq('party_role', 'client')
  if (pErr) throw pErr

  const linkedIds = [
    ...new Set([
      ...(matterLinks ?? []).map((m) => m.client_contact_id).filter((id): id is string => Boolean(id)),
      ...(parties ?? []).map((p) => p.contact_id),
    ]),
  ].filter((id) => !map.has(id))

  if (linkedIds.length) {
    const { data: extras, error: eErr } = await supabase
      .from('contacts')
      .select('id, kind, display_name, organization_name')
      .eq('firm_id', firmId)
      .is('archived_at', null)
      .in('id', linkedIds)
    if (eErr) throw eErr
    for (const c of extras ?? []) map.set(c.id, contactLabel(c))
  }

  return [...map.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name))
}