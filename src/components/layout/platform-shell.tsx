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
  if (pathname.startsWith('/platform/finance/subscription-billing') || pathname.startsWith('/platform/subscriptions')) {
    return { title: 'Subscription Billing', subtitle: 'Firm plans, trials, and subscription invoices.' }
  }
  if (pathname.startsWith('/platform/finance/overview')) {
    return { title: 'Financial Overview', subtitle: 'Platform subscription revenue and operating metrics.' }
  }
  if (pathname.startsWith('/platform/finance/invoices') || pathname.startsWith('/platform/invoices')) {
    return { title: 'Invoices', subtitle: 'Subscription invoices to registered firms.' }
  }
  if (pathname.startsWith('/platform/finance/reports') || pathname.startsWith('/platform/reports')) {
    return { title: 'Financial Reports', subtitle: 'Operator revenue and subscription analytics.' }
  }
  if (pathname.startsWith('/platform/finance/payment-verification')) {
    return { title: 'Payment Verification', subtitle: 'Review firm subscription payment proofs.' }
  }
  if (pathname.startsWith('/platform/finance/payment-settings')) {
    return { title: 'Payment Settings', subtitle: 'QR codes and manual payment methods.' }
  }
  if (pathname.startsWith('/platform/finance/payment-history')) {
    return { title: 'Payment History', subtitle: 'Verified subscription payment submissions.' }
  }
  if (pathname.startsWith('/platform/finance/')) {
    return { title: 'Billing & Finance', subtitle: 'CounselOne platform financial operations.' }
  }
  if (pathname.startsWith('/platform/settings/email-templates')) {
    return { title: 'Email templates', subtitle: 'Edit automated messages sent to firms and clients.' }
  }
  if (pathname.startsWith('/platform/ops/notification-outbox')) {
    return { title: 'Notification outbox', subtitle: 'Billing and trial reminders — email rows pending until Resend is live.' }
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