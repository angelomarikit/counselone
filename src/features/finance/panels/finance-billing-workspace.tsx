import { useState } from 'react'
import { BillingPanel } from '@/features/billing/billing-panel'
import { FinanceSampleBanner } from '@/features/finance/components/finance-sample-banner'
import { FinanceSectionTabs } from '@/features/finance/components/finance-section-tabs'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

const BILLING_TABS = [
  { id: 'create', label: 'Create Billing' },
  { id: 'history', label: 'Billing History' },
  { id: 'recurring', label: 'Recurring Billing' },
  { id: 'unbilled', label: 'Unbilled Time Entries' },
  { id: 'drafts', label: 'Draft Billing' },
  { id: 'approval', label: 'Billing Approval' },
] as const

export function FinanceBillingWorkspace({ firmId }: { firmId: string }) {
  const [tab, setTab] = useState<string>('create')

  return (
    <>
      <FinanceSampleBanner />
      <FinanceSectionTabs tabs={[...BILLING_TABS]} active={tab} onChange={setTab} />

      {tab === 'create' || tab === 'unbilled' || tab === 'drafts' ? (
        <BillingPanel firmId={firmId} />
      ) : (
        <Card>
          <CardContent className="py-10">
            <p className="text-sm text-muted">
              {BILLING_TABS.find((t) => t.id === tab)?.label} workflows are shown here using sample layouts in Phase 1.
              Production billing rules, recurring schedules, and approval chains will connect to firm data in a later
              phase.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button type="button" variant="primary" disabled>
                Preview action (Phase 1)
              </Button>
              <Button type="button" variant="ghost">
                Export sample register
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </>
  )
}