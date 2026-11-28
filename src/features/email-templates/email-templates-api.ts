import { supabase } from '@/lib/supabase'

export type EmailTemplateRow = {
  template_key: string
  audience: string
  title: string
  description: string
  subject_template: string
  body_template: string
  variable_hints: string[]
  is_override?: boolean
  sort_order?: number
}

export async function fetchPlatformEmailTemplates() {
  const { data, error } = await supabase.rpc('platform_list_email_templates')
  if (error) throw error
  return (data ?? []) as EmailTemplateRow[]
}

export async function savePlatformEmailTemplate(
  templateKey: string,
  subject: string,
  body: string,
) {
  const { error } = await supabase.rpc('platform_upsert_email_template', {
    p_template_key: templateKey,
    p_subject_template: subject,
    p_body_template: body,
  })
  if (error) throw error
}

export async function fetchFirmClientEmailTemplates(firmId: string) {
  const { data, error } = await supabase.rpc('firm_list_client_email_templates', { p_firm_id: firmId })
  if (error) throw error
  return (data ?? []) as EmailTemplateRow[]
}

export async function saveFirmClientEmailTemplate(
  firmId: string,
  templateKey: string,
  subject: string,
  body: string,
) {
  const { error } = await supabase.rpc('firm_upsert_client_email_template', {
    p_firm_id: firmId,
    p_template_key: templateKey,
    p_subject_template: subject,
    p_body_template: body,
  })
  if (error) throw error
}