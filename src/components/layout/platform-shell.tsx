import { useMemo, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { PlatformSidebar } from '@/components/layout/platform-sidebar'
import { PlatformTopBar } from '@/components/layout/platform-top-bar'

function pageMeta(pathname: string): { title: string; subtitle?: string } {
  if (pathname.startsWith('/platform/firms/') && pathname !== '/platform/firms') {
    return {
      title: 'Firm detail',
      subtitle: 'Members, subscription, and invitations (metadata only).',
    }
  }
  if (pathname.startsWith('/platform/firms')) {
    return {
      title: 'Firms',
      subtitle: 'Search tenants and manage subscription profiles.',
    }
  }
  if (pathname.startsWith('/platform/subscriptions')) {
    return { title: 'Firm subscriptions', subtitle: 'Billing profiles and manual invoices per firm.' }
  }
  if (pathname.startsWith('/platform/invoices')) {
    return { title: 'Invoices', subtitle: 'Draft, send, and record subscription payments.' }
  }
  if (pathname.startsWith('/platform/reports')) {
    return { title: 'Reports', subtitle: 'Revenue and subscription analytics.' }
  }
  if (pathname.startsWith('/platform/settings')) {
    return { title: 'Settings', subtitle: 'Platform billing identity and invoice defaults.' }
  }
  if (pathname.startsWith('/platform/provision')) {
    return {
      title: 'Provision firm',
      subtitle: 'Create workspaces and send managing-partner invitations.',
    }
  }
  return {
    title: 'Dashboard',
    subtitle: 'Overview of firms, members, and quick actions.',
  }
}

export function PlatformShell() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const { pathname } = useLocation()
  const meta = useMemo(() => pageMeta(pathname), [pathname])

  return (
    <div className="min-h-screen workpane-surface">
      <PlatformSidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((v) => !v)}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
      />

      <div
        className={`flex min-h-screen flex-col transition-[margin] duration-200 ${collapsed ? 'lg:ml-[72px]' : 'lg:ml-64'}`}
      >
        <PlatformTopBar
          title={meta.title}
          subtitle={meta.subtitle}
          onMenuClick={() => setMobileOpen(true)}
        />
        <main className="w-full flex-1 px-4 py-7 lg:px-10 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}