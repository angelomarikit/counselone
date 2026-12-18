import { createContext, useContext, useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { useFirmPermissions, useUserFirms } from '@/features/firms/use-firm-context'
import { useFirmRoleCodes } from '@/features/firms/use-firm-role-codes'
import { canAccessExpenseApproval } from '@/features/expenses/expense-approval-access'
import type { Firm } from '@/types/database'

interface FirmContextValue {
  firmId: string | undefined
  firm: Firm | undefined
  permissions: string[]
  isLoading: boolean
  hasPermission: (code: string) => boolean
  roleCodes: string[]
  canAccessExpenseApproval: boolean
}

const FirmContext = createContext<FirmContextValue | undefined>(undefined)

export function FirmProvider({ children }: { children: React.ReactNode }) {
  const { firmId } = useParams<{ firmId: string }>()
  const firmsQuery = useUserFirms()
  const permissionsQuery = useFirmPermissions(firmId)
  const roleCodesQuery = useFirmRoleCodes(firmId)

  const firm = firmsQuery.data?.find((item) => item.firm.id === firmId)?.firm

  const value = useMemo<FirmContextValue>(() => {
    const permissions = permissionsQuery.data ?? []
    const roleCodes = roleCodesQuery.data ?? []
    const initialFirmLoad = firmsQuery.isLoading && !firmsQuery.data
    const initialPermissionsLoad = Boolean(firmId) && permissionsQuery.isLoading && !permissionsQuery.data
    const initialRolesLoad = Boolean(firmId) && roleCodesQuery.isLoading && !roleCodesQuery.data
    return {
      firmId,
      firm,
      permissions,
      roleCodes,
      canAccessExpenseApproval: canAccessExpenseApproval(roleCodes),
      isLoading: initialFirmLoad || initialPermissionsLoad || initialRolesLoad,
      hasPermission: (code: string) => permissions.includes(code),
    }
  }, [
    firm,
    firmId,
    firmsQuery.data,
    firmsQuery.isLoading,
    permissionsQuery.data,
    permissionsQuery.isLoading,
    roleCodesQuery.data,
    roleCodesQuery.isLoading,
  ])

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