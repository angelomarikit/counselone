import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { FirmAccountType, FirmBillingStatus } from '@/types/database'
import {
  type FirmPlanContext,
  type PlanFeatureId,
  hasPlanFeature,
  isWorkspaceBillingLocked,
  normalizeSubscriptionPlan,
  parseSelectedAddons,
} from '@/lib/plan-entitlements'

export function useFirmPlanEntitlements(firmId: string | undefined) {
  const query = useQuery({
    queryKey: ['firm-plan-entitlements', firmId],
    enabled: Boolean(firmId),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_firm_plan_entitlements', { p_firm_id: firmId! })
      if (error) throw error
      const row = data as {
        subscription_plan?: string | null
        selected_addons?: unknown
        account_type?: FirmAccountType
        billing_status?: FirmBillingStatus
        trial_expired?: boolean
        workspace_locked?: boolean
      }
      const context: FirmPlanContext = {
        subscriptionPlan: normalizeSubscriptionPlan(row.subscription_plan),
        selectedAddons: parseSelectedAddons(row.selected_addons),
        accountType: row.account_type ?? 'trial',
        billingStatus: row.billing_status ?? 'none',
        trialExpired: Boolean(row.trial_expired),
      }
      return {
        context,
        workspaceLocked: Boolean(row.workspace_locked) || isWorkspaceBillingLocked(context),
      }
    },
    staleTime: 60_000,
  })

  const context = query.data?.context

  return {
    query,
    context,
    workspaceLocked: query.data?.workspaceLocked ?? false,
    canAccessFeature: (feature: PlanFeatureId) => (context ? hasPlanFeature(context, feature) : true),
  }
}