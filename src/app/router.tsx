import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom'
import { RegistrationProvisioningResume } from '@/features/registration/registration-provisioning-resume'
import { AppShell } from '@/components/layout/app-shell'
import { FirmProvider } from '@/features/firms/firm-provider'
import { PlatformRoute } from '@/features/auth/platform-route'
import { PostLoginEntry } from '@/features/auth/post-login-entry'
import { LandingPage } from '@/pages/marketing/landing-page'
import { ProtectedRoute } from '@/features/auth/protected-route'
import { InviteAcceptEntry } from '@/pages/auth/invite-accept-entry'
import { LoginPage } from '@/pages/auth/login-page'
import { RegisterPage } from '@/pages/auth/register-page'
import { PrivacyPolicyPage } from '@/pages/legal/privacy-policy-page'
import { TermsOfServicePage } from '@/pages/legal/terms-of-service-page'
import { AppHomeRedirect } from '@/pages/app/app-home-redirect'
import { AuditPage } from '@/pages/firm/audit-page'
import { FirmSettingsPage } from '@/pages/firm/settings-page'
import { SubscriptionPage } from '@/pages/firm/subscription-page'
import { OverviewPage } from '@/pages/firm/overview-page'
import { ProfileSettingsPage } from '@/pages/firm/profile-settings-page'
import { TeamPage } from '@/pages/firm/team-page'
import { PlatformShell } from '@/components/layout/platform-shell'
import { PlatformDashboardPage } from '@/pages/platform/platform-dashboard-page'
import { PlatformFirmDetailPage } from '@/pages/platform/platform-firm-detail-page'
import { PlatformFirmsPage } from '@/pages/platform/platform-firms-page'
import { PlatformProvisionPage } from '@/pages/platform/platform-provision-page'
import { PlatformSettingsPage } from '@/pages/platform/platform-settings-page'
import { PlatformEmailTemplatesPage } from '@/pages/platform/platform-email-templates-page'
import { PlatformNotificationOutboxPage } from '@/pages/platform/platform-notification-outbox-page'
import { MatterWorkspaceLayout } from '@/features/matters/matter-workspace-layout'
import { MattersPage } from '@/pages/firm/matters/matters-page'
import { ContactsPage } from '@/pages/firm/contacts/contacts-page'
import { IntakePage } from '@/pages/firm/intake/intake-page'
import { DocumentsPage } from '@/pages/firm/documents/documents-page'
import { TasksPage } from '@/pages/firm/tasks/tasks-page'
import { CalendarPage } from '@/pages/firm/calendar/calendar-page'
import { TimePage } from '@/pages/firm/time/time-page'
import { BillingPage } from '@/pages/firm/billing/billing-page'
import { ExpensesPage } from '@/pages/firm/expenses/expenses-page'
import { ExpenseApprovalPage } from '@/pages/firm/expenses/expense-approval-page'
import { CashbookPage } from '@/pages/firm/cashbook/cashbook-page'
import { FinanceOverviewPage } from '@/pages/firm/finance/finance-overview-page'
import { FinanceInvoicesPage } from '@/pages/firm/finance/finance-invoices-page'
import { FinancePaymentsPage } from '@/pages/firm/finance/finance-payments-page'
import { FinanceReceivablesPage } from '@/pages/firm/finance/finance-receivables-page'
import { FinanceRetainersTrustPage } from '@/pages/firm/finance/finance-retainers-trust-page'
import { FinanceReportsPage } from '@/pages/firm/finance/finance-reports-page'
import { FinanceTaxPage } from '@/pages/firm/finance/finance-tax-page'
import { PlatformFinanceOverviewPage } from '@/pages/platform/finance/platform-finance-overview-page'
import { PlatformFinanceSubscriptionBillingPage } from '@/pages/platform/finance/platform-finance-subscription-billing-page'
import { PlatformFinanceInvoicesPage } from '@/pages/platform/finance/platform-finance-invoices-page'
import { PlatformFinancePaymentsPage } from '@/pages/platform/finance/platform-finance-payments-page'
import { PlatformFinanceReceivablesPage } from '@/pages/platform/finance/platform-finance-receivables-page'
import { PlatformFinanceRecurringPage } from '@/pages/platform/finance/platform-finance-recurring-page'
import { PlatformFinanceExpensesPage } from '@/pages/platform/finance/platform-finance-expenses-page'
import { PlatformFinanceReportsPage } from '@/pages/platform/finance/platform-finance-reports-page'
import { PlatformFinanceBillingSettingsPage } from '@/pages/platform/finance/platform-finance-settings-page'
import { PlatformPaymentSettingsPage } from '@/pages/platform/finance/platform-payment-settings-page'
import { PlatformPaymentVerificationPage } from '@/pages/platform/finance/platform-payment-verification-page'
import { PlatformPaymentHistoryPage } from '@/pages/platform/finance/platform-payment-history-page'
import { SubscriptionCheckoutPage } from '@/pages/firm/subscription-checkout-page'
import { SubscriptionPaymentStatusPage } from '@/pages/firm/subscription-payment-status-page'
import { PracticeGroupsPage } from '@/pages/firm/practice-groups/practice-groups-page'
import { GovernancePage } from '@/pages/firm/governance/governance-page'
import { AppRouteError } from '@/components/errors/app-route-error'

function FirmLayout() {
  return (
    <FirmProvider>
      <AppShell />
    </FirmProvider>
  )
}

function RootLayout() {
  return (
    <>
      <RegistrationProvisioningResume />
      <Outlet />
    </>
  )
}

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
  { path: '/', element: <LandingPage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/privacy-policy', element: <PrivacyPolicyPage /> },
  { path: '/privacy', element: <Navigate to="/privacy-policy" replace /> },
  { path: '/terms', element: <TermsOfServicePage /> },
  // Pilot: forgot-password unlinked; route omitted until self-service recovery is enabled
  { path: '/invite/accept', element: <InviteAcceptEntry /> },
  {
    path: '/app',
    element: <ProtectedRoute />,
    children: [
      { index: true, element: <AppHomeRedirect /> },
      {
        path: ':firmId',
        element: <FirmLayout />,
        errorElement: <AppRouteError homeTo="/app" />,
        children: [
          { index: true, element: <Navigate to="overview" replace /> },
          { path: 'overview', element: <OverviewPage /> },
          { path: 'team', element: <TeamPage /> },
          { path: 'subscription', element: <Navigate to="settings/subscription" replace /> },
          { path: 'settings', element: <FirmSettingsPage /> },
          { path: 'settings/subscription', element: <SubscriptionPage /> },
          { path: 'settings/subscription/checkout', element: <SubscriptionCheckoutPage /> },
          { path: 'settings/subscription/payment/:paymentRef', element: <SubscriptionPaymentStatusPage /> },
          { path: 'settings/profile', element: <ProfileSettingsPage /> },
          { path: 'audit', element: <AuditPage /> },
          {
            path: 'matters',
            children: [
              { index: true, element: <MattersPage /> },
              { path: ':matterId', element: <Navigate to="overview" replace /> },
              { path: ':matterId/:tab', element: <MatterWorkspaceLayout /> },
            ],
          },
          { path: 'contacts', element: <ContactsPage /> },
          { path: 'intake', element: <IntakePage /> },
          { path: 'documents', element: <DocumentsPage /> },
          { path: 'calendar', element: <CalendarPage /> },
          { path: 'tasks', element: <TasksPage /> },
          { path: 'time', element: <TimePage /> },
          { path: 'billing', element: <BillingPage /> },
          { path: 'expenses', element: <ExpensesPage /> },
          { path: 'expenses/approval', element: <ExpenseApprovalPage /> },
          { path: 'finance/overview', element: <FinanceOverviewPage /> },
          { path: 'finance/invoices', element: <FinanceInvoicesPage /> },
          { path: 'finance/payments', element: <FinancePaymentsPage /> },
          { path: 'finance/receivables', element: <FinanceReceivablesPage /> },
          { path: 'finance/retainers-trust', element: <FinanceRetainersTrustPage /> },
          { path: 'finance/tax', element: <FinanceTaxPage /> },
          { path: 'finance/reports', element: <FinanceReportsPage /> },
          { path: 'finance/billing-settings', element: <Navigate to="../settings" replace /> },
          { path: 'finance/email-templates', element: <Navigate to="../settings" replace /> },
          { path: 'cashbook', element: <CashbookPage /> },
          { path: 'funds', element: <Navigate to="../finance/retainers-trust" replace /> },
          { path: 'retainers', element: <Navigate to="../finance/retainers-trust" replace /> },
          { path: 'reports', element: <Navigate to="../finance/reports" replace /> },
          { path: 'practice-groups', element: <PracticeGroupsPage /> },
          { path: 'governance', element: <GovernancePage /> },
        ],
      },
    ],
  },
  {
    path: '/platform',
    element: <ProtectedRoute />,
    children: [
      {
        element: <PlatformRoute />,
        children: [
          {
            element: <PlatformShell />,
            errorElement: <AppRouteError homeTo="/platform" />,
            children: [
              { index: true, element: <PlatformDashboardPage /> },
              { path: 'firms', element: <PlatformFirmsPage /> },
              { path: 'firms/:firmId', element: <PlatformFirmDetailPage /> },
              { path: 'finance/overview', element: <PlatformFinanceOverviewPage /> },
              { path: 'finance/subscription-billing', element: <PlatformFinanceSubscriptionBillingPage /> },
              { path: 'finance/invoices', element: <PlatformFinanceInvoicesPage /> },
              { path: 'finance/payments', element: <PlatformFinancePaymentsPage /> },
              { path: 'finance/payment-verification', element: <PlatformPaymentVerificationPage /> },
              { path: 'finance/payment-history', element: <PlatformPaymentHistoryPage /> },
              { path: 'finance/payment-settings', element: <PlatformPaymentSettingsPage /> },
              { path: 'finance/receivables', element: <PlatformFinanceReceivablesPage /> },
              { path: 'finance/recurring-billing', element: <PlatformFinanceRecurringPage /> },
              { path: 'finance/expenses', element: <PlatformFinanceExpensesPage /> },
              { path: 'finance/tax', element: <Navigate to="../finance/overview" replace /> },
              { path: 'finance/reports', element: <PlatformFinanceReportsPage /> },
              { path: 'finance/billing-settings', element: <PlatformFinanceBillingSettingsPage /> },
              { path: 'subscriptions', element: <Navigate to="../finance/subscription-billing" replace /> },
              { path: 'invoices', element: <Navigate to="../finance/invoices" replace /> },
              { path: 'reports', element: <Navigate to="../finance/reports" replace /> },
              { path: 'settings', element: <PlatformSettingsPage /> },
              { path: 'settings/email-templates', element: <PlatformEmailTemplatesPage /> },
              { path: 'ops/notification-outbox', element: <PlatformNotificationOutboxPage /> },
              { path: 'provision', element: <PlatformProvisionPage /> },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <PostLoginEntry /> },
    ],
  },
])