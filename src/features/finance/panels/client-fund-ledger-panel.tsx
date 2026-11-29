import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { AppLoader } from '@/components/layout/app-loader'
import { Alert } from '@/components/ui/alert'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import { formatMoney } from '@/lib/money'
import { formatUserError } from '@/lib/user-messages'

type LedgerRow = {
  id: string
  account_name: string
  client_name: string
  matter_ref: string
  entry_type: string
  amount: number
  currency: string
  entry_date: string
  description: string
  reference: string
}

export function ClientFundLedgerPanel({ firmId }: { firmId: string }) {
  const query = useQuery({
    queryKey: ['firm-client-fund-ledger', firmId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_firm_client_fund_ledger', {
        p_firm_id: firmId,
        p_limit: 150,
      })
      if (error) throw error
      return (data ?? []) as LedgerRow[]
    },
  })

  if (query.isLoading) return <AppLoader variant="content" label="Loading client fund ledger…" />
  if (query.error) return <Alert variant="error">{formatUserError(query.error, 'Could not load ledger.')}</Alert>

  const rows = query.data ?? []

  if (!rows.length) {
    return (
      <Alert variant="info">
        No trust ledger entries yet. Open trust accounts under Trust funds and record deposits or disbursements.
      </Alert>
    )
  }

  return (
    <FinanceDataTable
      rows={rows}
      columns={[
        { key: 'entry_date', header: 'Date' },
        { key: 'account_name', header: 'Trust account' },
        { key: 'client_name', header: 'Client' },
        { key: 'matter_ref', header: 'Matter' },
        { key: 'entry_type', header: 'Type', render: (r) => r.entry_type.replaceAll('_', ' ') },
        {
          key: 'amount',
          header: 'Amount',
          align: 'right',
          render: (r) => formatMoney(Number(r.amount), r.currency),
        },
        { key: 'description', header: 'Description' },
        { key: 'reference', header: 'Reference' },
      ]}
    />
  )
}