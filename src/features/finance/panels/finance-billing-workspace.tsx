import { useState } from 'react'
import { BillingPanel } from '@/features/billing/billing-panel'
import { FirmBillingInvoiceList } from '@/features/finance/components/firm-billing-invoice-list'
import { FinanceSectionTabs } from '@/features/finance/components/finance-section-tabs'
import { Card, CardContent } from '@/components/ui/card'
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
      <FinanceSectionTabs tabs={[...BILLING_TABS]} active={tab} onChange={setTab} />

      {tab === 'create' || tab === 'unbilled' ? <BillingPanel firmId={firmId} /> : null}
      {tab === 'drafts' ? (
        <>
          <BillingPanel firmId={firmId} />
          <div className="mt-8">
            <h2 className="mb-3 font-display text-lg font-semibold text-midnight-navy">Draft register</h2>
            <FirmBillingInvoiceList firmId={firmId} statusFilter="draft" />
          </div>
        </>
      ) : null}
      {tab === 'history' ? (
        <FirmBillingInvoiceList firmId={firmId} statusFilter="issued" />
      ) : null}
      {tab === 'recurring' || tab === 'approval' ? (
        <Card>
          <CardContent className="py-10">
            <p className="text-sm text-muted">
              {BILLING_TABS.find((t) => t.id === tab)?.label} is planned for a later release. Use issued invoices and
              manual billing for now.
            </p>
          </CardContent>
        </Card>
      ) : null}
    </>
  )
}