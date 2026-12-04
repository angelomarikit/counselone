import { useState } from 'react'
import { BillingPanel } from '@/features/billing/billing-panel'
import { FirmBillingInvoiceList } from '@/features/finance/components/firm-billing-invoice-list'
import { FinanceSectionTabs } from '@/features/finance/components/finance-section-tabs'
import { FirmRecurringBillingPanel } from '@/features/finance/panels/firm-recurring-billing-panel'
import { FirmUnbilledMattersPanel } from '@/features/finance/panels/firm-unbilled-matters-panel'
import { Alert } from '@/components/ui/alert'
const BILLING_TABS = [
  { id: 'create', label: 'Create Billing' },
  { id: 'manual', label: 'Manual Billing' },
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

      {tab === 'create' ? (
        <BillingPanel firmId={firmId} onSwitchView={(v) => setTab(v === 'manual' ? 'manual' : 'create')} />
      ) : null}
      {tab === 'manual' ? <BillingPanel firmId={firmId} view="manual" /> : null}
      {tab === 'unbilled' ? <FirmUnbilledMattersPanel firmId={firmId} /> : null}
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
      {tab === 'recurring' ? <FirmRecurringBillingPanel firmId={firmId} /> : null}
      {tab === 'approval' ? (
        <>
          <Alert variant="info" className="mb-4">
            Draft invoices pending partner review. Open a draft in Billing → Create to issue when approved.
          </Alert>
          <FirmBillingInvoiceList firmId={firmId} statusFilter="draft" />
        </>
      ) : null}
    </>
  )
}