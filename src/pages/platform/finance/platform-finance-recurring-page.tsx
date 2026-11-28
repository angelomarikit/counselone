import { useState } from 'react'
import { PlatformFinancePageHeader } from '@/features/platform-finance/components/platform-finance-page-header'
import { PlatformFinanceNotice } from '@/features/platform-finance/components/platform-finance-notice'
import { FinanceSectionTabs } from '@/features/finance/components/finance-section-tabs'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

const TABS = [
  { id: 'monthly', label: 'Monthly billing' },
  { id: 'annual', label: 'Annual billing' },
  { id: 'schedules', label: 'Renewal schedules' },
]

export function PlatformFinanceRecurringPage() {
  const [tab, setTab] = useState('monthly')
  return (
    <div className="mx-auto w-full max-w-7xl">
      <PlatformFinancePageHeader
        title="Recurring Billing"
        description="Monthly and annual subscription cycles, proration rules, and renewal automation for firm plans."
      />
      <PlatformFinanceNotice />
      <FinanceSectionTabs tabs={TABS} active={tab} onChange={setTab} />
      <Card>
        <CardContent className="py-10 text-sm text-muted">
          Recurring billing orchestration connects to existing `firm_subscription_profiles` and platform invoice RPCs.
          Phase 1 provides layout for {TABS.find((t) => t.id === tab)?.label?.toLowerCase()} without changing production schedules.
          <div className="mt-6">
            <Button type="button" disabled>
              Configure schedule (Phase 1)
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}