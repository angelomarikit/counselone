import { NavLink, useParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react'
import { NAV_GROUPS, isNavItemAvailable } from '@/config/navigation'
import { useFirm } from '@/features/firms/firm-provider'
import { NAV_ITEM_PLAN_FEATURE } from '@/lib/plan-entitlements'
import { useFirmPlanEntitlements } from '@/features/subscription/use-firm-plan-entitlements'
import { cn } from '@/lib/utils'

export function Sidebar({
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
  const { firmId } = useParams<{ firmId: string }>()
  const { firm, hasPermission, roleCodes } = useFirm()
  const { canAccessFeature, query: planQuery } = useFirmPlanEntitlements(firmId)
  const logoSrc = firm?.logo_url
    ? `${firm.logo_url}${firm.logo_url.includes('?') ? '&' : '?'}v=${encodeURIComponent(firm.updated_at)}`
    : ''

  const base = firmId ? `/app/${firmId}` : '/app'

  return (
    <>
      <MobileSidebarBackdrop mobileOpen={mobileOpen} onMobileClose={onMobileClose} />
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex flex-col border-r border-white/5 bg-linear-to-b from-midnight-navy/95 to-midnight-navy text-white shadow-[4px_0_24px_rgba(0,0,0,0.12)] transition-all duration-200',
          collapsed ? 'w-[72px]' : 'w-64',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-3">
          {!collapsed ? (
            <div className="flex min-w-0 items-center gap-2 px-2">
              {logoSrc ? (
                <img src={logoSrc} alt="" className="h-9 w-auto max-w-[140px] object-contain object-left" />
              ) : (
                <div className="min-w-0">
                  <div className="truncate font-display text-xl font-semibold tracking-tight text-warm-ivory">
                    {firm?.name ?? 'CounselOne'}
                  </div>
                  <div className="text-[10px] font-medium uppercase tracking-[0.2em] text-muted-gold/90">Legal practice</div>
                </div>
              )}
            </div>
          ) : logoSrc ? (
            <img src={logoSrc} alt="" className="mx-auto h-8 w-8 rounded object-contain" />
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
          {NAV_GROUPS.map((group) => (
            <div key={group.id} className="mb-5">
              {!collapsed ? (
                <div className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wide text-white/45">
                  {group.label}
                </div>
              ) : null}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const available = isNavItemAvailable(item)
                  const permissionOk = item.permissionsAny?.length
                    ? item.permissionsAny.some((code) => hasPermission(code))
                    : !item.permission || hasPermission(item.permission)
                  const rolesOk =
                    !item.rolesAny?.length || item.rolesAny.some((code) => roleCodes.includes(code))
                  const permitted = permissionOk && rolesOk
                  const planFeature = NAV_ITEM_PLAN_FEATURE[item.id]
                  const planAllowed =
                    !planFeature || planQuery.isLoading || canAccessFeature(planFeature)
                  const enabled = available && permitted && planAllowed
                  const Icon = item.icon

                  if (available && permitted && !planAllowed && planFeature) {
                    return (
                      <li key={item.id}>
                        <NavLink
                          to={`${base}/${item.path}`}
                          onClick={onMobileClose}
                          className={cn(
                            'flex items-center gap-3 rounded-lg px-2.5 py-2.5 text-sm font-medium text-white/55 hover:bg-white/5 hover:text-white/80',
                            collapsed && 'justify-center',
                          )}
                          title="Upgrade subscription to unlock"
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          {!collapsed ? (
                            <>
                              <span className="flex-1 truncate">{item.label}</span>
                              <Lock className="h-3 w-3 text-muted-gold" />
                            </>
                          ) : null}
                        </NavLink>
                      </li>
                    )
                  }

                  if (!enabled) {
                    return (
                      <li key={item.id}>
                        <div
                          className={cn(
                            'flex items-center gap-3 rounded-md px-2 py-2 text-sm text-white/35',
                            collapsed && 'justify-center',
                          )}
                          title={!available ? `Phase ${item.phaseAvailable}` : 'Insufficient permissions'}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          {!collapsed ? (
                            <>
                              <span className="flex-1 truncate">{item.label}</span>
                              <Lock className="h-3 w-3" />
                            </>
                          ) : null}
                        </div>
                      </li>
                    )
                  }

                  return (
                    <li key={item.id}>
                      <NavLink
                        to={`${base}/${item.path}`}
                        end={item.matchEnd}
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
          ))}
        </nav>
      </aside>
    </>
  )
}

function MobileSidebarBackdrop({
  mobileOpen,
  onMobileClose,
}: {
  mobileOpen: boolean
  onMobileClose: () => void
}) {
  if (!mobileOpen) return null
  return (
    <button
      type="button"
      aria-label="Close navigation"
      className="fixed inset-0 z-30 bg-midnight-navy/50 lg:hidden"
      onClick={onMobileClose}
    />
  )
}