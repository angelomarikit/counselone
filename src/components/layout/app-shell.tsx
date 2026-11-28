import { useMemo, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { getTrialBarPreviewDays } from '@/lib/registration-session'
import { TrialAnnouncementBar, type TrialBarDays } from '@/features/subscription/trial-announcement-bar'
import { AppLoader } from '@/components/layout/app-loader'
import { Sidebar } from '@/components/layout/sidebar'
import { TopBar } from '@/components/layout/top-bar'
import { FirmBrandEffect } from '@/features/firms/firm-brand-effect'
import { useFirm } from '@/features/firms/firm-provider'
import type { BreadcrumbItem } from '@/components/layout/breadcrumbs'

export function AppShell() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const { firm, firmId, isLoading, hasPermission } = useFirm()
  const trialPreviewDays = useMemo(() => {
    const value = getTrialBarPreviewDays()
    if (value === null || value === 'paid') return null
    const days = value === -1 ? 0 : value
    return days as TrialBarDays
  }, [location.key])

  const breadcrumbs = useMemo(() => {
    const parts = location.pathname.split('/').filter(Boolean)
    const items: BreadcrumbItem[] = [
      { label: 'App', href: firmId ? `/app/${firmId}/overview` : '/app' },
    ]
    if (firm?.name) items.push({ label: firm.name })
    const page = parts[parts.length - 1]
    if (page && page !== firmId) {
      items.push({ label: page.replace(/-/g, ' ') })
    }
    return items
  }, [firm?.name, firmId, location.pathname])

  return (
    <div className="min-h-screen workpane-surface">
      <FirmBrandEffect paletteId={firm?.brand_palette_id} />
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((v) => !v)}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
      />

      <div
        className={`flex min-h-screen flex-col transition-[margin] duration-200 ${collapsed ? 'lg:ml-[72px]' : 'lg:ml-64'}`}
      >
        <TopBar breadcrumbs={breadcrumbs} onMenuClick={() => setMobileOpen(true)} />
        {trialPreviewDays !== null && firmId ? (
          <TrialAnnouncementBar
            daysRemaining={trialPreviewDays}
            canManageBilling={hasPermission('settings.update')}
          />
        ) : null}
        <main className="w-full flex-1 px-4 py-7 lg:px-10 lg:py-8">
          {isLoading ? (
            <AppLoader variant="content" label="Loading firm workspace…" />
          ) : firmId && !firm ? (
            <Navigate to="/app" replace />
          ) : (
            <Outlet />
          )}
        </main>
      </div>
    </div>
  )
}