import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/auth-context'
import { supabase } from '@/lib/supabase'

export function useFirmRoleCodes(firmId: string | undefined) {
  const { user, isConfigured } = useAuth()

  return useQuery({
    queryKey: ['firm-role-codes', firmId, user?.id],
    enabled: Boolean(firmId && user?.id && isConfigured),
    queryFn: async (): Promise<string[]> => {
      if (!firmId || !user?.id) return []

      const { data: membership, error: memErr } = await supabase
        .from('firm_memberships')
        .select('id')
        .eq('firm_id', firmId)
        .eq('user_id', user.id)
        .eq('status', 'active')
        .maybeSingle()
      if (memErr) throw memErr
      if (!membership) return []

      const { data: mrs, error: mrErr } = await supabase
        .from('membership_roles')
        .select('role_id')
        .eq('membership_id', membership.id)
      if (mrErr) throw mrErr

      const roleIds = (mrs ?? []).map((r) => r.role_id)
      if (!roleIds.length) return []

      const { data: roles, error: rolesErr } = await supabase.from('roles').select('code').in('id', roleIds)
      if (rolesErr) throw rolesErr
      return (roles ?? []).map((r) => r.code)
    },
  })
}