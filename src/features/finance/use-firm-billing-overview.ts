import { useQuery } from '@tanstack/react-query'
import { parseFirmBillingOverview } from '@/features/finance/firm-billing-overview'
import { supabase } from '@/lib/supabase'

export function useFirmBillingOverview(firmId: string | undefined, currency?: string) {
  return useQuery({
    queryKey: ['firm-billing-overview', firmId, currency],
    enabled: Boolean(firmId),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_firm_billing_overview', {
        p_firm_id: firmId!,
        p_currency: currency ?? undefined,
      })
      if (error) throw error
      return parseFirmBillingOverview(data)
    },
    staleTime: 60_000,
  })
}