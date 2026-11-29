import { supabase } from '@/lib/supabase'

export type PlatformNotificationRow = {
  id: string
  firm_id: string | null
  firm_name: string | null
  kind: string
  channel: string
  status: string
  recipient_email: string | null
  subject: string | null
  scheduled_for: string
  created_at: string
}

export async function fetchPlatformNotificationDeliveries(status?: string) {
  const { data, error } = await supabase.rpc('platform_list_notification_deliveries', {
    p_status: status && status !== 'all' ? status : undefined,
    p_limit: 100,
  })
  if (error) throw error
  return (data ?? []) as PlatformNotificationRow[]
}