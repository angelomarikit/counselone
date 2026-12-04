import { createContext, useContext, useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { useFirmPermissions, useUserFirms } from '@/features/firms/use-firm-context'
import type { Firm } from '@/types/database'

interface FirmContextValue {
  firmId: string | undefined
  firm: Firm | undefined
  permissions: string[]
  isLoading: boolean
  hasPermission: (code: string) => boolean
}

const FirmContext = createContext<FirmContextValue | undefined>(undefined)

export function FirmProvider({ children }: { children: React.ReactNode }) {
  const { firmId } = useParams<{ firmId: string }>()
  const firmsQuery = useUserFirms()
  const permissionsQuery = useFirmPermissions(firmId)

  const firm = firmsQuery.data?.find((item) => item.firm.id === firmId)?.firm

  const value = useMemo<FirmContextValue>(() => {
    const permissions = permissionsQuery.data ?? []
    return {
      firmId,
      firm,
      permissions,
      isLoading: firmsQuery.isLoading || permissionsQuery.isLoading,
      hasPermission: (code: string) => permissions.includes(code),
    }
  }, [firm, firmId, firmsQuery.isLoading, permissionsQuery.data, permissionsQuery.isLoading])

  return <FirmContext.Provider value={value}>{children}</FirmContext.Provider>
}

export function useFirm() {
  const ctx = useContext(FirmContext)
  if (!ctx) throw new Error('useFirm must be used within FirmProvider')
  return ctx
}

/** Safe on platform routes that reuse firm finance panels without a firm workspace context. */
export function useOptionalFirm() {
  return useContext(FirmContext)
}