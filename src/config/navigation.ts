import type { LucideIcon } from 'lucide-react'
import {
  BadgeDollarSign,
  BarChart3,
  Briefcase,
  Building2,
  Calendar,
  ClipboardList,
  FileText,
  FolderOpen,
  Gavel,
  LayoutDashboard,
  Scale,
  CreditCard,
  Settings,
  Shield,
  Timer,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'

export type NavPhase = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

export interface NavItem {
  id: string
  label: string
  path: string
  icon: LucideIcon
  /** Required when `permissionsAny` is not set */
  permission?: string
  /** Show nav when user has any listed permission */
  permissionsAny?: string[]
  /** Show only when the member has one of these firm role codes (e.g. managing_partner). */
  rolesAny?: string[]
  /** NavLink `end` — use when another item’s path extends this one (e.g. expenses vs expenses/approval). */
  matchEnd?: boolean
  phaseAvailable: NavPhase
  children?: NavItem[]
}

export interface NavGroup {
  id: string
  label: string
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'workspace',
    label: 'Workspace',
    items: [
      {
        id: 'overview',
        label: 'Overview',
        path: 'overview',
        icon: LayoutDashboard,
        permission: 'dashboard.read',
        phaseAvailable: 1,
      },
      {
        id: 'matters',
        label: 'Matters',
        path: 'matters',
        icon: Briefcase,
        permission: 'matter.read',
        phaseAvailable: 2,
      },
      {
        id: 'contacts',
        label: 'Clients & Contacts',
        path: 'contacts',
        icon: Users,
        permission: 'contact.read',
        phaseAvailable: 2,
      },
      {
        id: 'intake',
        label: 'Client Intake',
        path: 'intake',
        icon: UserPlus,
        permission: 'intake.read',
        phaseAvailable: 2,
      },
      {
        id: 'documents',
        label: 'Documents',
        path: 'documents',
        icon: FolderOpen,
        permission: 'document.read',
        phaseAvailable: 3,
      },
      {
        id: 'calendar',
        label: 'Calendar',
        path: 'calendar',
        icon: Calendar,
        permission: 'calendar.read',
        phaseAvailable: 4,
      },
      {
        id: 'tasks',
        label: 'Tasks & Workflow',
        path: 'tasks',
        icon: ClipboardList,
        permission: 'task.read',
        phaseAvailable: 4,
      },
      { id: 'time', label: 'Time Entries', path: 'time', icon: Timer, permission: 'time.read', phaseAvailable: 5 },
    ],
  },
  {
    id: 'firm-billing',
    label: 'Firm Billing',
    items: [
      {
        id: 'finance-overview',
        label: 'Financial Overview',
        path: 'finance/overview',
        icon: LayoutDashboard,
        permissionsAny: ['billing.read', 'report.read'],
        phaseAvailable: 5,
      },
      {
        id: 'billing',
        label: 'Billing',
        path: 'billing',
        icon: BadgeDollarSign,
        permission: 'billing.read',
        phaseAvailable: 5,
      },
      {
        id: 'finance-invoices',
        label: 'Invoices',
        path: 'finance/invoices',
        icon: FileText,
        permission: 'billing.read',
        phaseAvailable: 5,
      },
      {
        id: 'finance-payments',
        label: 'Payments',
        path: 'finance/payments',
        icon: CreditCard,
        permission: 'billing.read',
        phaseAvailable: 5,
      },
      {
        id: 'finance-receivables',
        label: 'Accounts Receivable',
        path: 'finance/receivables',
        icon: ClipboardList,
        permissionsAny: ['billing.read', 'report.read'],
        phaseAvailable: 5,
      },
      {
        id: 'finance-retainers-trust',
        label: 'Retainers & Trust Funds',
        path: 'finance/retainers-trust',
        icon: Scale,
        permissionsAny: ['retainer.read', 'trust.read'],
        phaseAvailable: 7,
      },
      {
        id: 'expenses',
        label: 'Expenses & Disbursements',
        path: 'expenses',
        icon: Wallet,
        permission: 'expense.read',
        matchEnd: true,
        phaseAvailable: 6,
      },
      {
        id: 'expense-approval',
        label: 'Expense approval',
        path: 'expenses/approval',
        icon: ClipboardList,
        permission: 'expense.approve',
        rolesAny: ['managing_partner', 'firm_admin'],
        phaseAvailable: 6,
      },
      {
        id: 'finance-reports',
        label: 'Financial Reports',
        path: 'finance/reports',
        icon: BarChart3,
        permission: 'report.read',
        phaseAvailable: 6,
      },
      {
        id: 'finance-tax',
        label: 'Tax & BIR',
        path: 'finance/tax',
        icon: Scale,
        permissionsAny: ['billing.read', 'settings.read'],
        phaseAvailable: 6,
      },
    ],
  },
  {
    id: 'admin',
    label: 'Firm Administration',
    items: [
      { id: 'team', label: 'Team Management', path: 'team', icon: Users, permission: 'team.read', phaseAvailable: 1 },
      {
        id: 'practice-groups',
        label: 'Practice Groups',
        path: 'practice-groups',
        icon: Building2,
        permission: 'practice.read',
        phaseAvailable: 8,
      },
      {
        id: 'governance',
        label: 'Firm Governance',
        path: 'governance',
        icon: Gavel,
        permissionsAny: ['governance.read', 'team.manage'],
        phaseAvailable: 8,
      },
      {
        id: 'audit',
        label: 'Audit History',
        path: 'audit',
        icon: Shield,
        permission: 'audit.read',
        phaseAvailable: 1,
      },
      {
        id: 'subscription',
        label: 'Subscription & Plan',
        path: 'settings/subscription',
        icon: CreditCard,
        permission: 'settings.read',
        phaseAvailable: 1,
      },
      {
        id: 'settings',
        label: 'Settings',
        path: 'settings',
        icon: Settings,
        permission: 'settings.read',
        phaseAvailable: 1,
      },
    ],
  },
]

export const CURRENT_PHASE: NavPhase = 8

export function isNavItemAvailable(item: NavItem) {
  return item.phaseAvailable <= CURRENT_PHASE
}