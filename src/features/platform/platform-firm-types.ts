import type { FirmAccountType, FirmBillingStatus, FirmStatus } from '@/types/database'

export type PlatformFirmListRow = {
  firm_id: string
  name: string
  slug: string
  status: FirmStatus
  default_currency: string
  timezone: string
  account_type: FirmAccountType
  seat_limit: number
  monthly_amount_php: number
  billing_status: FirmBillingStatus
  active_member_count: number
  created_at: string
}

export type PlatformFirmDetail = {
  firm: {
    id: string
    name: string
    slug: string
    status: FirmStatus
    legal_name: string | null
    default_currency: string
    timezone: string
    created_at: string
  }
  subscription: {
    account_type: FirmAccountType
    seat_limit: number
    monthly_amount_php: number
    billing_status: FirmBillingStatus
    xendit_customer_id: string | null
    operator_notes: string | null
    updated_at: string
  }
  counts: {
    active_members: number
    invited_members: number
  }
}

export function parsePlatformFirmDetail(data: unknown): PlatformFirmDetail {
  return data as PlatformFirmDetail
}

export function accountTypeLabel(type: FirmAccountType): string {
  switch (type) {
    case 'partner':
      return 'Partner'
    case 'standard':
      return 'Standard'
    case 'trial':
      return 'Trial'
    case 'suspended_billing':
      return 'Suspended billing'
    default:
      return type
  }
}

export function billingStatusLabel(status: FirmBillingStatus): string {
  switch (status) {
    case 'none':
      return 'No billing'
    case 'payment_pending':
      return 'Payment pending'
    case 'active':
      return 'Active'
    case 'past_due':
      return 'Past due'
    default:
      return status
  }
}