import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

export function useFirmMemberOptions(firmId: string | undefined) {
  return useQuery({
    queryKey: ['firm-member-options', firmId],
    enabled: Boolean(firmId),
    queryFn: async () => {
      const { data: memberships, error: mErr } = await supabase
        .from('firm_memberships')
        .select('user_id')
        .eq('firm_id', firmId!)
        .eq('status', 'active')
      if (mErr) throw mErr
      const ids = (memberships ?? []).map((m) => m.user_id)
      if (!ids.length) return []
      const { data: profiles, error: pErr } = await supabase
        .from('profiles')
        .select('id, full_name, email')
        .in('id', ids)
      if (pErr) throw pErr
      return (profiles ?? []).map((p) => ({
        id: p.id,
        label: p.full_name?.trim() || p.email,
      }))
    },
  })
}