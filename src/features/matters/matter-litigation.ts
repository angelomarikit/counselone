import type { MatterCategory, MatterClientRole } from '@/types/database'

export const LITIGATION_DB_KEYS = [
  'case_title',
  'docket_number',
  'court_name',
  'court_branch',
  'court_city',
  'court_province',
  'case_type',
  'court_type',
  'jurisdiction',
  'client_role',
] as const

export type MatterLitigationPayload = {
  case_title: string | null
  docket_number: string | null
  court_name: string | null
  court_branch: string | null
  court_city: string | null
  court_province: string | null
  case_type: string | null
  court_type: string | null
  jurisdiction: string | null
  client_role: MatterClientRole
}

export function emptyLitigationPayload(): MatterLitigationPayload {
  return {
    case_title: null,
    docket_number: null,
    court_name: null,
    court_branch: null,
    court_city: null,
    court_province: null,
    case_type: null,
    court_type: null,
    jurisdiction: null,
    client_role: 'unknown',
  }
}

export function litigationPayloadFromForm(
  category: MatterCategory,
  values: {
    case_title?: string
    docket_number?: string
    court_name?: string
    court_branch?: string
    court_city?: string
    court_province?: string
    case_type?: string
    court_type?: string
    jurisdiction?: string
    client_role: MatterClientRole
  },
): MatterLitigationPayload {
  if (category !== 'litigation') return emptyLitigationPayload()

  const trim = (s: string | undefined) => s?.trim() || null
  return {
    case_title: trim(values.case_title),
    docket_number: trim(values.docket_number),
    court_name: trim(values.court_name),
    court_branch: trim(values.court_branch),
    court_city: trim(values.court_city),
    court_province: trim(values.court_province),
    case_type: trim(values.case_type),
    court_type: trim(values.court_type),
    jurisdiction: trim(values.jurisdiction),
    client_role: values.client_role,
  }
}

export function matterHasLitigationData(matter: {
  case_title?: string | null
  docket_number?: string | null
  court_name?: string | null
  court_branch?: string | null
  court_city?: string | null
  court_province?: string | null
  case_type?: string | null
  court_type?: string | null
  jurisdiction?: string | null
  client_role?: MatterClientRole | null
}): boolean {
  return Boolean(
    matter.case_title ||
      matter.docket_number ||
      matter.court_name ||
      matter.court_branch ||
      matter.court_city ||
      matter.court_province ||
      matter.case_type ||
      matter.court_type ||
      matter.jurisdiction ||
      (matter.client_role && matter.client_role !== 'unknown'),
  )
}