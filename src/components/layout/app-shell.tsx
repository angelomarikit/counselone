import { useMemo, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { TrialAnnouncementBar } from '@/features/subscription/trial-announcement-bar'
import { SubscriptionPaymentDueBar } from '@/features/subscription/subscription-payment-due-bar'
import { useFirmWorkspaceBanners } from '@/features/subscription/use-firm-workspace-banners'
import { AppLoader } from '@/components/layout/app-loader'
import { Sidebar } from '@/components/layout/sidebar'
import { TopBar } from '@/components/layout/top-bar'
import { FirmBrandEffect } from '@/features/firms/firm-brand-effect'
import { useFirm } from '@/features/firms/firm-provider'
import { FirmPlanRouteGuard } from '@/features/subscription/firm-plan-route-guard'
import type { BreadcrumbItem } from '@/components/layout/breadcrumbs'

export function AppShell() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const { firm, firmId, isLoading, hasPermission } = useFirm()
  const { trial: trialBanner, paymentDue } = useFirmWorkspaceBanners(firmId, Boolean(firmId))
  const canManageBilling = hasPermission('settings.update')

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
        {trialBanner && firmId ? (
          <TrialAnnouncementBar
            daysRemaining={trialBanner.daysRemaining}
            canManageBilling={canManageBilling}
            trialEndsAt={trialBanner.trialEndsAt}
            hoursRemaining={trialBanner.hoursRemaining}
          />
        ) : null}
        {paymentDue && firmId ? (
          <SubscriptionPaymentDueBar
            invoiceNumber={paymentDue.invoiceNumber}
            dueDate={paymentDue.dueDate}
            amountPhp={paymentDue.amountPhp}
            daysUntilDue={paymentDue.daysUntilDue}
            canManageBilling={canManageBilling}
          />
        ) : null}
        <main className="min-w-0 flex-1 overflow-x-hidden px-4 py-6 sm:px-6 sm:py-7 lg:px-10 lg:py-8">
          {isLoading ? (
            <AppLoader variant="content" label="Loading firm workspace…" />
          ) : firmId && !firm ? (
            <Navigate to="/app" replace />
          ) : (
            <FirmPlanRouteGuard>
              <Outlet />
            </FirmPlanRouteGuard>
          )}
        </main>
      </div>
    </div>
  )
}