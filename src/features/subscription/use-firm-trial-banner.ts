import { useQuery } from '@tanstack/react-query'
import { getTrialBarPreviewDays } from '@/lib/registration-session'
import { supabase } from '@/lib/supabase'
import type { TrialBarDays } from '@/features/subscription/trial-announcement-bar'

type TrialSubscriptionPayload = {
  is_trialing?: boolean
  trial_expired?: boolean
  trial_days_remaining?: number | null
  billing_status?: string
  account_type?: string
}

export function useFirmTrialBanner(firmId: string | undefined, enabled: boolean) {
  const preview = getTrialBarPreviewDays()

  const subscriptionQuery = useQuery({
    queryKey: ['firm-trial-banner', firmId],
    enabled: Boolean(firmId && enabled),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_firm_subscription', { p_firm_id: firmId! })
      if (error) throw error
      return data as TrialSubscriptionPayload
    },
    staleTime: 60_000,
  })

  if (preview !== null) {
    if (preview === 'paid') return { mode: 'hidden' as const }
    const days = preview === -1 ? 0 : preview
    return {
      mode: 'preview' as const,
      daysRemaining: Math.max(0, days) as TrialBarDays,
      expired: days <= 0,
    }
  }

  const sub = subscriptionQuery.data
  if (!sub) return { mode: 'hidden' as const }

  if (sub.account_type === 'partner') {
    return { mode: 'hidden' as const }
  }

  if (sub.billing_status === 'active' && !sub.is_trialing && !sub.trial_expired) {
    return { mode: 'hidden' as const }
  }

  if (sub.trial_expired) {
    return { mode: 'live' as const, daysRemaining: 0 as TrialBarDays, expired: true }
  }

  if (sub.is_trialing && typeof sub.trial_days_remaining === 'number') {
    const days = Math.max(0, Math.min(15, sub.trial_days_remaining)) as TrialBarDays
    return { mode: 'live' as const, daysRemaining: days, expired: false }
  }

  return { mode: 'hidden' as const }
}