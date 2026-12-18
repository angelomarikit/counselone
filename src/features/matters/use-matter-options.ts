import { useQuery } from '@tanstack/react-query'
import { fetchMatterOptions } from '@/features/matters/matter-options'

export function useMatterOptions(firmId: string | undefined, options?: { limit?: number; enabled?: boolean }) {
  const limit = options?.limit ?? 300
  return useQuery({
    queryKey: ['matter-options', firmId, limit],
    enabled: Boolean(firmId) && (options?.enabled ?? true),
    queryFn: () => fetchMatterOptions(firmId!, limit),
    staleTime: 60_000,
  })
}