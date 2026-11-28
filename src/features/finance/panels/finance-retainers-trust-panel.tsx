import { useState } from 'react'
import { Alert } from '@/components/ui/alert'
import { ClientFundsPanel } from '@/features/funds/client-funds-panel'
import { FinanceSampleBanner } from '@/features/finance/components/finance-sample-banner'
import { FinanceSectionTabs } from '@/features/finance/components/finance-section-tabs'
import { RetainersPanel } from '@/features/retainers/retainers-panel'

const TABS = [
  { id: 'retainers', label: 'Retainer agreements' },
  { id: 'advances', label: 'Advance professional fees' },
  { id: 'trust', label: 'Client trust funds' },
  { id: 'ledger', label: 'Client fund ledger' },
]

export function FinanceRetainersTrustPanel({ firmId }: { firmId: string }) {
  const [tab, setTab] = useState('retainers')

  return (
    <>
      <FinanceSampleBanner />
      <Alert variant="warning" className="mb-6">
        Client trust funds and unearned advances are segregated from firm revenue. Trust balances never post to operating
        income automatically.
      </Alert>
      <FinanceSectionTabs tabs={TABS} active={tab} onChange={setTab} />

      {tab === 'retainers' || tab === 'advances' ? <RetainersPanel firmId={firmId} /> : null}
      {tab === 'trust' ? <ClientFundsPanel firmId={firmId} /> : null}
      {tab === 'ledger' ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-sm text-muted">
          Per-client and per-matter ledger views with deposit, utilization, replenishment, and refund history will connect
          here. Sample ledger rows are omitted where live trust accounts already exist.
        </div>
      ) : null}
    </>
  )
}