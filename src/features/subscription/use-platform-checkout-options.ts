import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

export type PlatformCheckoutOptions = {
  xendit_checkout_enabled: boolean
  manual_payments_enabled: boolean
}

export function usePlatformCheckoutOptions() {
  return useQuery({
    queryKey: ['platform-subscription-checkout-options'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_platform_subscription_checkout_options')
      if (error) throw error
      return data as PlatformCheckoutOptions
    },
    staleTime: 60_000,
  })
}