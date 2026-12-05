import { supabase } from '@/lib/supabase'

export type BillingNotificationSettings = {
  client_reminder_days_before: number
  trial_reminder_days_before: number
  auto_client_reminders_enabled: boolean
  auto_notify_on_issue: boolean
}

export type NotificationDeliveryRow = {
  id: string
  kind: string
  channel: string
  status: string
  recipient_email: string | null
  subject: string
  created_at: string
}

export async function fetchBillingNotificationSettings(firmId: string) {
  const { data, error } = await supabase.rpc('get_firm_billing_notification_settings', { p_firm_id: firmId })
  if (error) throw error
  const row = data as BillingNotificationSettings & { auto_notify_on_issue?: boolean }
  return {
    ...row,
    auto_notify_on_issue: row.auto_notify_on_issue ?? true,
  }
}

export async function saveBillingNotificationSettings(
  firmId: string,
  settings: BillingNotificationSettings,
) {
  const { error } = await supabase.rpc('upsert_firm_billing_notification_settings', {
    p_firm_id: firmId,
    p_client_reminder_days_before: settings.client_reminder_days_before,
    p_trial_reminder_days_before: settings.trial_reminder_days_before,
    p_auto_client_reminders_enabled: settings.auto_client_reminders_enabled,
    p_auto_notify_on_issue: settings.auto_notify_on_issue,
  })
  if (error) throw error
}

export async function resendClientInvoiceNotification(
  firmId: string,
  invoiceId: string,
  recipientContactIds?: string[],
) {
  const { data, error } = await supabase.rpc('firm_resend_client_invoice_notification', {
    p_firm_id: firmId,
    p_invoice_id: invoiceId,
    p_recipient_contact_ids: recipientContactIds?.length ? recipientContactIds : undefined,
  })
  if (error) throw error
  return data as { queued?: boolean }
}

export async function resendClientBillingStatementNotification(
  firmId: string,
  invoiceId: string,
  recipientContactIds?: string[],
) {
  const { data, error } = await supabase.rpc('firm_resend_client_billing_statement_notification', {
    p_firm_id: firmId,
    p_invoice_id: invoiceId,
    p_recipient_contact_ids: recipientContactIds?.length ? recipientContactIds : undefined,
  })
  if (error) throw error
  return data as { queued_email_count?: number; skipped_email?: boolean }
}

export async function listNotificationDeliveries(firmId: string) {
  const { data, error } = await supabase.rpc('list_firm_notification_deliveries', {
    p_firm_id: firmId,
    p_limit: 30,
  })
  if (error) throw error
  return (data ?? []) as NotificationDeliveryRow[]
}