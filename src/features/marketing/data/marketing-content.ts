import type { LucideIcon } from 'lucide-react'
import {
  Briefcase,
  Building2,
  Calendar,
  FileText,
  GitBranch,
  HandCoins,
  Landmark,
  LineChart,
  Lock,
  Plug,
  Receipt,
  Scale,
  Search,
  ShieldCheck,
  Timer,
  Upload,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react'

export type ModuleCard = {
  id: string
  title: string
  summary: string
  icon: LucideIcon
  bullets: string[]
}

export const MARKETING_TRIAL_CTA_LABEL = 'Start 15 days free trial'
export const MARKETING_TRIAL_CTA_HREF = '/register'

export const CORE_MODULES: ModuleCard[] = [
  {
    id: 'matter-ops',
    title: 'Matter Operations',
    summary: 'Litigation and non-litigation matters in a unified workspace.',
    icon: Briefcase,
    bullets: [
      'Eight-tab matter workspace',
      'Matter numbers and litigation docket fields',
      'Parties, teams, hearings, and deadlines',
    ],
  },
  {
    id: 'documents',
    title: 'Document and Knowledge Management',
    summary: 'Central library with folders, versions, and firm-scoped search.',
    icon: FileText,
    bullets: ['Folder hierarchy', 'Version history', 'Matter-linked storage'],
  },
  {
    id: 'workflow',
    title: 'Workflow Coordination',
    summary: 'Tasks, calendar, and deadlines aligned to legal work.',
    icon: GitBranch,
    bullets: ['Task assignment and priorities', 'Legal calendar', 'Team workload views'],
  },
  {
    id: 'billing',
    title: 'Time, Billing and Collections',
    summary: 'Time capture, multi-currency invoices, and payment records.',
    icon: Timer,
    bullets: ['Billable and non-billable time', 'Branded invoices', 'Outstanding balances'],
  },
  {
    id: 'expenses',
    title: 'Matter Expenses and Receipts',
    summary: 'Track disbursements and billable expenses on matters.',
    icon: Receipt,
    bullets: ['Filing fees and receipts', 'Vendor and tax details', 'Expense approvals'],
  },
  {
    id: 'cashbook',
    title: 'Cashbook and Matter Profitability',
    summary: 'Income, expenses, and matter-level financial visibility.',
    icon: LineChart,
    bullets: ['Cashbook transactions', 'Unbilled work', 'Financial reports'],
  },
  {
    id: 'trust',
    title: 'Client Funds, Trust and Retainers',
    summary: 'Separate client funds with ledgers and retainer tracking.',
    icon: Landmark,
    bullets: ['Trust balances', 'Disbursements and refunds', 'Low-balance monitoring'],
  },
  {
    id: 'intake',
    title: 'Client Intake and Relationship Management',
    summary: 'Inquiries, contacts, and conversion into active matters.',
    icon: Users,
    bullets: ['Lead qualification', 'Conflict checking', 'Engagement agreement workflow'],
  },
  {
    id: 'governance',
    title: 'Firm Governance',
    summary: 'Roles, matter access, audit history, and configuration.',
    icon: ShieldCheck,
    bullets: ['Role-based permissions', 'Team management', 'Audit trails'],
  },
]

export const ENTERPRISE_CARDS = [
  {
    title: 'Multi-team operations',
    description: 'Coordinate work across offices, teams, and practice groups.',
    icon: Users,
  },
  {
    title: 'Practice-group configuration',
    description: 'Configure matter types, templates, and internal workflows.',
    icon: Building2,
  },
  {
    title: 'Role and matter permissions',
    description: 'Control who can access firm resources and individual matters.',
    icon: Lock,
  },
  {
    title: 'Audit history',
    description: 'Maintain records of important operational actions.',
    icon: Search,
  },
  {
    title: 'Workflow standardization',
    description: 'Standardize recurring legal processes across the firm.',
    icon: GitBranch,
  },
  {
    title: 'Reporting and visibility',
    description: 'Monitor workloads, deadlines, and financial performance.',
    icon: LineChart,
  },
  {
    title: 'Integration options',
    description: 'Advanced business integrations beyond standard Google and Outlook calendar sync.',
    icon: Plug,
  },
  {
    title: 'Migration support',
    description: 'Structured imports from spreadsheets and legacy systems.',
    icon: Upload,
  },
  {
    title: 'Training and adoption',
    description: 'Administrator and user onboarding support.',
    icon: UserCheck,
  },
] as const

export const LIFECYCLE_STAGES = [
  {
    id: 'intake',
    title: 'Client Intake',
    description: 'Capture inquiries and qualify new client opportunities.',
    icon: Users,
    highlight: true,
  },
  {
    id: 'conflict',
    title: 'Conflict Review',
    description: 'Review parties and relationships before engagement.',
    icon: Scale,
  },
  {
    id: 'engagement',
    title: 'Engagement Agreement',
    description: 'Prepare firm engagement terms for client review.',
    icon: FileText,
  },
  {
    id: 'signature',
    title: 'Client Signature',
    description: 'Collect client approval on engagement agreements.',
    icon: HandCoins,
  },
  {
    id: 'activation',
    title: 'Matter Activation',
    description: 'Activate matters after conflict clearance and signed engagement.',
    icon: Briefcase,
  },
  {
    id: 'work',
    title: 'Documents and Tasks',
    description: 'Coordinate documents, tasks, and calendar deadlines.',
    icon: Calendar,
  },
  {
    id: 'time',
    title: 'Time and Billing',
    description: 'Capture time, issue invoices, and record payments.',
    icon: Timer,
  },
  {
    id: 'collections',
    title: 'Collections and Reporting',
    description: 'Monitor collections and firm-level reporting.',
    icon: Wallet,
  },
  {
    id: 'closure',
    title: 'Matter Closure',
    description: 'Close matters with retained history and audit records.',
    icon: ShieldCheck,
    highlight: true,
  },
] as const

export const SECURITY_CARDS = [
  {
    title: 'Secure cloud infrastructure',
    description: 'Hosted on modern cloud infrastructure with encrypted transport (TLS) and access-controlled services.',
  },
  {
    title: 'Granular permissions',
    description: 'Firm and matter permissions enforced through role-based access policies.',
  },
  {
    title: 'Audit history',
    description: 'Administrative and operational events recorded for accountability.',
  },
  {
    title: 'Private document access',
    description: 'Documents stored in private firm-scoped storage with access checks.',
  },
  {
    title: 'Role-based access controls',
    description: 'Partners, lawyers, and staff receive only the permissions their role allows.',
  },
  {
    title: 'Firm-level data isolation',
    description: 'Each firm workspace is logically isolated with row-level security in the database.',
  },
] as const

export const FAQ_ITEMS = [
  {
    q: 'What is CounselOne?',
    a: 'CounselOne is a connected legal practice management platform for matters, documents, workflows, billing, trust funds, and firm governance.',
  },
  {
    q: 'Who is CounselOne designed for?',
    a: 'Licensed attorneys and law firms that need a secure, multi-user workspace for operational legal work.',
  },
  {
    q: 'Can multiple lawyers and staff members use the platform?',
    a: 'Yes. Firms invite team members with role-based permissions and matter-level access controls.',
  },
  {
    q: 'Does CounselOne support litigation and non-litigation matters?',
    a: 'Yes. Matters support litigation-specific fields such as case titles and docket numbers as well as general matter workflows.',
  },
  {
    q: 'Can clients sign engagement agreements online?',
    a: 'Engagement agreement capabilities are on the product roadmap. Contact us for the current availability in your deployment.',
  },
  {
    q: 'Does CounselOne support multiple currencies?',
    a: 'Yes. Firms can configure a default currency and work with multi-currency financial records where enabled.',
  },
  {
    q: 'How does subscription pricing work?',
    a: 'CounselOne offers Practice and Enterprise plans with per-seat pricing. The first licensed seat and each additional seat are priced separately; optional add-ons cover storage, migration, and custom integrations. Monthly pilot launch pricing (through January 2027) is shown on the pricing section of this page.',
  },
  {
    q: 'Can we connect our existing calendar?',
    a: 'Google Calendar and Microsoft Outlook calendar export integrations are available in firm settings when configured for your environment.',
  },
  {
    q: 'Can we migrate existing firm records?',
    a: 'Structured migration support is available as a scoped service. Speak with our team about your data sources.',
  },
  {
    q: 'How can we schedule a product demonstration?',
    a: 'Choose Start 15 days free trial on this page to register and begin your trial workspace. Our team can follow up if you need a guided walkthrough.',
  },
] as const