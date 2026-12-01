import { supabase } from '@/lib/supabase'

/** Send any pending notification_deliveries for this firm via Resend (Edge Function). */
export async function flushFirmPendingEmails(firmId: string) {
  const { data, error } = await supabase.functions.invoke('flush-firm-pending-emails', {
    body: { firm_id: firmId },
  })
  if (error) throw error
  return data as { ok?: boolean; sent?: number; failed?: number }
}