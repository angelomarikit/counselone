import type { LucideIcon } from 'lucide-react'
import {
  BarChart3,
  Building2,
  ClipboardCheck,
  ClipboardList,
  History,
  Inbox,
  Landmark,
  LayoutDashboard,
  Mail,
  Receipt,
  RefreshCw,
  Settings,
  UserPlus,
  Wallet,
  Wrench,
} from 'lucide-react'

export type PlatformNavItem = {
  to: string
  label: string
  icon: LucideIcon
  end: boolean
}

export const PLATFORM_NAV_OVERVIEW: PlatformNavItem[] = [
  { to: '/platform', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/platform/firms', label: 'Firms', icon: Building2, end: false },
]

export const PLATFORM_NAV_BILLING_FINANCE: PlatformNavItem[] = [
  { to: '/platform/finance/overview', label: 'Financial Overview', icon: LayoutDashboard, end: false },
  { to: '/platform/finance/subscription-billing', label: 'Subscription Billing', icon: RefreshCw, end: false },
  { to: '/platform/finance/payment-verification', label: 'Payment Verification', icon: ClipboardCheck, end: false },
  { to: '/platform/finance/payment-history', label: 'Payment History', icon: History, end: false },
  { to: '/platform/finance/invoices', label: 'Invoices', icon: Receipt, end: false },
  { to: '/platform/finance/receivables', label: 'Accounts Receivable', icon: ClipboardList, end: false },
  { to: '/platform/finance/expenses', label: 'Expenses', icon: Wallet, end: false },
  { to: '/platform/finance/reports', label: 'Financial Reports', icon: BarChart3, end: false },
  { to: '/platform/finance/tax', label: 'Tax Compliance (BIR)', icon: Landmark, end: false },
  { to: '/platform/finance/payment-settings', label: 'Payment Settings', icon: Wrench, end: false },
  { to: '/platform/finance/billing-settings', label: 'Billing Settings', icon: Settings, end: false },
]

export const PLATFORM_NAV_ADMIN: PlatformNavItem[] = [
  { to: '/platform/settings', label: 'Settings', icon: Settings, end: false },
  { to: '/platform/settings/email-templates', label: 'Email templates', icon: Mail, end: false },
  { to: '/platform/ops/notification-outbox', label: 'Notification outbox', icon: Inbox, end: false },
  { to: '/platform/provision', label: 'Provision firm', icon: UserPlus, end: false },
]