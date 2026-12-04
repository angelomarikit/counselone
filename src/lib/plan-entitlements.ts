import {
  MARKETING_PRICING_CATALOG,
  getMarketingPackage,
  type MarketingAddonId,
  type MarketingPackageId,
} from '@/lib/marketing-pricing'
import type { FirmAccountType, FirmBillingStatus } from '@/types/database'

/** Product features gated by subscription package or paid add-ons (aligned with billing catalog). */
export type PlanFeatureId =
  | 'practice_groups'
  | 'firm_governance'
  | 'advanced_financial_reports'
  | 'calendar_external_sync'
  | 'expanded_document_storage'

export type FirmPlanContext = {
  subscriptionPlan: MarketingPackageId
  selectedAddons: MarketingAddonId[]
  accountType: FirmAccountType
  billingStatus: FirmBillingStatus
  trialExpired: boolean
}

const ENTERPRISE_FEATURES: PlanFeatureId[] = [
  'practice_groups',
  'firm_governance',
  'advanced_financial_reports',
]

const ADDON_FEATURES: Record<MarketingAddonId, PlanFeatureId[]> = {
  extra_storage: ['expanded_document_storage'],
  migration_onboarding: [],
  custom_integrations: ['calendar_external_sync'],
  specialized_implementation: [],
}

const ADDON_BY_ID = Object.fromEntries(MARKETING_PRICING_CATALOG.addons.map((a) => [a.id, a])) as Record<
  MarketingAddonId,
  (typeof MARKETING_PRICING_CATALOG.addons)[number]
>

export const NAV_ITEM_PLAN_FEATURE: Record<string, PlanFeatureId> = {
  'practice-groups': 'practice_groups',
  governance: 'firm_governance',
  'finance-reports': 'advanced_financial_reports',
}

export function isWorkspaceBillingLocked(ctx: FirmPlanContext): boolean {
  if (ctx.accountType === 'partner') return false
  if (ctx.billingStatus === 'active') return false
  return ctx.trialExpired || ctx.accountType === 'suspended_billing'
}

export function hasPlanFeature(ctx: FirmPlanContext, feature: PlanFeatureId): boolean {
  if (ctx.accountType === 'partner') return true

  for (const addonId of ctx.selectedAddons) {
    if (ADDON_FEATURES[addonId]?.includes(feature)) return true
  }

  if (ctx.subscriptionPlan === 'enterprise') return true
  if (ENTERPRISE_FEATURES.includes(feature)) return false

  if (feature === 'expanded_document_storage' || feature === 'calendar_external_sync') {
    return false
  }

  return true
}

export function planFeatureLockMessage(feature: PlanFeatureId, ctx: FirmPlanContext): {
  title: string
  description: string
  cta: string
  needsAddon?: MarketingAddonId
  needsEnterprise?: boolean
} {
  const pkg = getMarketingPackage(ctx.subscriptionPlan)

  if (feature === 'expanded_document_storage') {
    const addon = ADDON_BY_ID.extra_storage
    return {
      title: 'Additional document storage',
      description: `${addon.name} is not on your subscription. Add it under Subscription & Plan to upload more firm documents.`,
      cta: 'Review subscription & add-ons',
      needsAddon: 'extra_storage',
    }
  }

  if (feature === 'calendar_external_sync') {
    const addon = ADDON_BY_ID.custom_integrations
    return {
      title: 'Calendar integrations',
      description: `${addon.name} is required for Google Calendar and Outlook sync. Your ${pkg.name} plan can still use the built-in legal calendar.`,
      cta: 'Add calendar integrations',
      needsAddon: 'custom_integrations',
    }
  }

  const enterprise = getMarketingPackage('enterprise')
  const labels: Record<PlanFeatureId, string> = {
    practice_groups: 'Practice groups & multi-team setup',
    firm_governance: 'Firm governance & advanced access controls',
    advanced_financial_reports: 'Advanced financial & profitability reports',
    calendar_external_sync: 'Calendar integrations',
    expanded_document_storage: 'Expanded document storage',
  }

  return {
    title: labels[feature],
    description: `Included on the ${enterprise.name} plan. You are on ${pkg.name}. Upgrade your CounselOne subscription to unlock this module.`,
    cta: 'Upgrade plan',
    needsEnterprise: true,
  }
}

export function parseSelectedAddons(raw: unknown): MarketingAddonId[] {
  if (!Array.isArray(raw)) return []
  const allowed = new Set(MARKETING_PRICING_CATALOG.addons.map((a) => a.id))
  return raw.filter((id): id is MarketingAddonId => typeof id === 'string' && allowed.has(id as MarketingAddonId))
}

export function normalizeSubscriptionPlan(raw: string | null | undefined): MarketingPackageId {
  if (raw === 'enterprise' || raw === 'professional') return raw
  return 'professional'
}

/** Routes reachable when trial ended / billing suspended (subscribe or read profile). */
export function isPathAllowedWhenBillingLocked(pathname: string, firmId: string): boolean {
  const prefix = `/app/${firmId}/`
  if (!pathname.startsWith(prefix)) return true
  const rest = pathname.slice(prefix.length)
  return (
    rest === 'settings/subscription' ||
    rest.startsWith('settings/subscription/') ||
    rest === 'settings' ||
    rest.startsWith('settings/profile')
  )
}