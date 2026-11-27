import { Link } from 'react-router-dom'
import type { MatterRecord } from '@/features/matters/matter-workspace-layout'
import { TimeEntriesPanel } from '@/features/billing/time-entries-panel'
import { ExpensesPanel } from '@/features/expenses/expenses-panel'
import { useFirm } from '@/features/firms/firm-provider'
import { Button } from '@/components/ui/button'

export function MatterFinancialsTab({ matter }: { matter: MatterRecord }) {
  const { hasPermission } = useFirm()
  const base = `/app/${matter.firm_id}`

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {hasPermission('billing.read') ? (
          <Link to={`${base}/billing`}>
            <Button type="button" variant="secondary" size="sm">
              Firm billing
            </Button>
          </Link>
        ) : null}
        {hasPermission('time.read') ? (
          <Link to={`${base}/time`}>
            <Button type="button" variant="ghost" size="sm">
              All time entries
            </Button>
          </Link>
        ) : null}
        {hasPermission('expense.read') ? (
          <Link to={`${base}/expenses`}>
            <Button type="button" variant="ghost" size="sm">
              Firm expenses
            </Button>
          </Link>
        ) : null}
      </div>
      {hasPermission('time.read') ? <TimeEntriesPanel firmId={matter.firm_id} matterId={matter.id} /> : null}
      {hasPermission('expense.read') ? <ExpensesPanel firmId={matter.firm_id} matterId={matter.id} /> : null}
      {!hasPermission('time.read') && !hasPermission('expense.read') ? (
        <p className="text-sm text-muted">You do not have permission to view matter financials.</p>
      ) : null}
    </div>
  )
}