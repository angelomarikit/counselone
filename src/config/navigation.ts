import type { LucideIcon } from 'lucide-react'
import {
  BadgeDollarSign,
  Briefcase,
  Building2,
  Calendar,
  ClipboardList,
  FileText,
  FolderOpen,
  Gavel,
  LayoutDashboard,
  PiggyBank,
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
    ],
  },
  {
    id: 'financial',
    label: 'Financial Management',
    items: [
      { id: 'time', label: 'Time Entries', path: 'time', icon: Timer, permission: 'time.read', phaseAvailable: 5 },
      {
        id: 'billing',
        label: 'Billing & Collections',
        path: 'billing',
        icon: BadgeDollarSign,
        permission: 'billing.read',
        phaseAvailable: 5,
      },
      {
        id: 'expenses',
        label: 'Expenses & Receipts',
        path: 'expenses',
        icon: Wallet,
        permission: 'expense.read',
        phaseAvailable: 6,
      },
      {
        id: 'cashbook',
        label: 'Cashbook',
        path: 'cashbook',
        icon: PiggyBank,
        permission: 'cashbook.read',
        phaseAvailable: 6,
      },
      {
        id: 'funds',
        label: 'Client Funds & Trust',
        path: 'funds',
        icon: Scale,
        permission: 'trust.read',
        phaseAvailable: 7,
      },
      {
        id: 'retainers',
        label: 'Retainers',
        path: 'retainers',
        icon: FileText,
        permission: 'retainer.read',
        phaseAvailable: 7,
      },
      {
        id: 'reports',
        label: 'Reports',
        path: 'reports',
        icon: FileText,
        permission: 'report.read',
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
        label: 'Subscription',
        path: 'subscription',
        icon: CreditCard,
        permission: 'settings.read',
        phaseAvailable: 8,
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