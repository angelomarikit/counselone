import { NavLink } from 'react-router-dom'
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  LayoutDashboard,
  Receipt,
  Settings,
  UserPlus,
  BarChart3,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const NAV_MAIN = [
  { to: '/platform', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/platform/firms', label: 'Firms', icon: Building2, end: false },
  { to: '/platform/subscriptions', label: 'Firm subscriptions', icon: CreditCard, end: false },
  { to: '/platform/invoices', label: 'Invoices', icon: Receipt, end: false },
  { to: '/platform/reports', label: 'Reports', icon: BarChart3, end: false },
] as const

const NAV_SYSTEM = [
  { to: '/platform/settings', label: 'Settings', icon: Settings, end: false },
  { to: '/platform/provision', label: 'Provision firm', icon: UserPlus, end: false },
] as const

export function PlatformSidebar({
  collapsed,
  onToggle,
  mobileOpen,
  onMobileClose,
}: {
  collapsed: boolean
  onToggle: () => void
  mobileOpen: boolean
  onMobileClose: () => void
}) {
  return (
    <>
      {mobileOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-30 bg-midnight-navy/50 lg:hidden"
          onClick={onMobileClose}
        />
      ) : null}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex flex-col border-r border-white/5 bg-linear-to-b from-[#142533] to-midnight-navy text-white shadow-[4px_0_24px_rgba(0,0,0,0.12)] transition-all duration-200',
          collapsed ? 'w-[72px]' : 'w-64',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-3">
          {!collapsed ? (
            <div className="px-2">
              <div className="font-display text-xl font-semibold tracking-tight text-[#f4f2ed]">
                Counsel<span className="text-muted-gold">One</span>
              </div>
              <div className="text-[10px] font-medium uppercase tracking-[0.2em] text-muted-gold/90">Platform ops</div>
            </div>
          ) : (
            <div className="mx-auto font-display text-sm font-semibold text-muted-gold">C1</div>
          )}
          <button
            type="button"
            onClick={onToggle}
            className="hidden rounded-md p-1.5 text-white/70 hover:bg-white/10 lg:inline-flex"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-4">
          <NavGroup title="Billing" collapsed={collapsed} items={NAV_MAIN} onMobileClose={onMobileClose} />
          <NavGroup title="Admin" collapsed={collapsed} items={NAV_SYSTEM} onMobileClose={onMobileClose} className="mt-6" />
        </nav>

        {!collapsed ? (
          <div className="border-t border-white/10 px-4 py-4 text-xs leading-relaxed text-white/50">
            Operator console only — no firm matter content.
          </div>
        ) : null}
      </aside>
    </>
  )
}

function NavGroup({
  title,
  collapsed,
  items,
  onMobileClose,
  className,
}: {
  title: string
  collapsed: boolean
  items: readonly { to: string; label: string; icon: typeof LayoutDashboard; end: boolean }[]
  onMobileClose: () => void
  className?: string
}) {
  return (
    <div className={className}>
      {!collapsed ? (
        <div className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wide text-white/45">{title}</div>
      ) : null}
      <ul className="space-y-0.5">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.end}
                onClick={onMobileClose}
                className={({ isActive }) =>
                  cn(
                    'relative flex items-center gap-3 rounded-lg px-2.5 py-2.5 text-sm font-medium transition-all duration-150',
                    collapsed && 'justify-center',
                    isActive
                      ? 'bg-white/10 text-white shadow-inner'
                      : 'text-white/75 hover:bg-white/5 hover:text-white',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {!collapsed && isActive ? (
                      <span className="absolute left-0 top-1/2 h-6 w-0.5 -translate-y-1/2 rounded-full bg-muted-gold" />
                    ) : null}
                    <Icon className={cn('h-4 w-4 shrink-0', isActive && 'text-muted-gold')} />
                    {!collapsed ? <span className="truncate">{item.label}</span> : null}
                  </>
                )}
              </NavLink>
            </li>
          )
        })}
      </ul>
    </div>
  )
}