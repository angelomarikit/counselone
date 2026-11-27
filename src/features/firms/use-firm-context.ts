import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Firm, FirmMembership } from '@/types/database'
import { useAuth } from '@/features/auth/auth-context'

export interface FirmWithMembership {
  firm: Firm
  membership: FirmMembership
}

export function useUserFirms() {
  const { user, isConfigured } = useAuth()

  return useQuery({
    queryKey: ['firms', user?.id],
    enabled: Boolean(user?.id && isConfigured),
    queryFn: async (): Promise<FirmWithMembership[]> => {
      if (!user?.id) return []

      const { data: memberships, error: membershipError } = await supabase
        .from('firm_memberships')
        .select('*')
        .eq('user_id', user.id)
        .eq('status', 'active')

      if (membershipError) throw membershipError
      if (!memberships?.length) return []

      const firmIds = memberships.map((m) => m.firm_id)
      const { data: firms, error: firmError } = await supabase.from('firms').select('*').in('id', firmIds)
      if (firmError) throw firmError

      const firmMap = new Map((firms ?? []).map((f) => [f.id, f]))
      return memberships.flatMap((membership) => {
        const firm = firmMap.get(membership.firm_id)
        if (!firm) return []
        return [{ firm, membership }]
      })
    },
  })
}

export function useFirmPermissions(firmId: string | undefined) {
  const { isConfigured } = useAuth()

  return useQuery({
    queryKey: ['permissions', firmId],
    enabled: Boolean(firmId && isConfigured),
    queryFn: async () => {
      if (!firmId) return [] as string[]
      const { data, error } = await supabase.rpc('user_permission_codes', {
        p_firm_id: firmId,
      })
      if (error) throw error
      return (data ?? []) as string[]
    },
  })
}