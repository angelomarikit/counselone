import { PlatformFinancePageHeader } from '@/features/platform-finance/components/platform-finance-page-header'
import { PlatformFinanceNotice } from '@/features/platform-finance/components/platform-finance-notice'
import { FinanceSectionTabs } from '@/features/finance/components/finance-section-tabs'
import { useState } from 'react'
import { PlatformSubscriptionsPage } from '@/pages/platform/platform-subscriptions-page'

const TABS = [
  { id: 'firms', label: 'Firm subscriptions' },
  { id: 'trials', label: 'Free trials' },
  { id: 'overdue', label: 'Overdue accounts' },
  { id: 'history', label: 'Billing history' },
]

export function PlatformFinanceSubscriptionBillingPage() {
  const [tab, setTab] = useState('firms')

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4">
      <PlatformFinancePageHeader
        title="Subscription Billing"
        description="Manage firm plans, 15-day trials, subscription invoices, upgrades, and cancellations without duplicating firm client billing."
      />
      <PlatformFinanceNotice />
      <FinanceSectionTabs tabs={TABS} active={tab} onChange={setTab} />
      {tab === 'firms' ? <PlatformSubscriptionsPage embedded /> : (
        <div className="rounded-xl border border-dashed border-border bg-warm-ivory/30 px-6 py-12 text-center text-sm text-muted">
          {TABS.find((t) => t.id === tab)?.label} tools will extend existing subscription RPCs in a later phase. Firm subscription
          profiles and manual invoices remain available under the Firm subscriptions tab.
        </div>
      )}
    </div>
  )
}