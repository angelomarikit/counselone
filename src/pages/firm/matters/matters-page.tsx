import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Plus, Search } from 'lucide-react'
import { flexRender } from '@tanstack/react-table'
import {
  getCoreRowModel,
  getPaginationRowModel,
  legacyCreateColumnHelper,
  useLegacyTable,
  type LegacyColumnDef,
} from '@tanstack/react-table/legacy'
import { PageHeader } from '@/components/layout/page-header'
import { EmptyState } from '@/components/layout/empty-state'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { MatterCreateForm } from '@/features/matters/matter-create-form'
import { enrichMatterRowsWithClientCompany } from '@/features/matters/matter-options'
import { formatMatterLabel, matterMatchesSearch } from '@/lib/matter-label'
import { supabase } from '@/lib/supabase'

type MatterRow = {
  id: string
  reference_number: string
  title: string
  status: string
  matter_category: string
  docket_number: string | null
  opened_on: string | null
  client_contact_id: string | null
  clientCompanyName: string
}

const columnHelper = legacyCreateColumnHelper<MatterRow>()

export function MattersPage() {
  const { firmId } = useParams<{ firmId: string }>()
  const queryClient = useQueryClient()
  const [, setSearchParams] = useSearchParams()
  const [showCreate, setShowCreate] = useState(() => {
    if (typeof window === 'undefined') return false
    return new URLSearchParams(window.location.search).get('new') === '1'
  })

  const setCreateOpen = (open: boolean) => {
    setShowCreate(open)
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (open) next.set('new', '1')
        else next.delete('new')
        return next
      },
      { replace: true },
    )
  }
  const [globalFilter, setGlobalFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const query = useQuery({
    queryKey: ['matters', firmId],
    enabled: Boolean(firmId),
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('matters')
        .select('id, reference_number, title, status, matter_category, docket_number, opened_on, client_contact_id')
        .eq('firm_id', firmId!)
        .order('created_at', { ascending: false })
      if (qErr) throw qErr
      const enriched = await enrichMatterRowsWithClientCompany(
        firmId!,
        (data ?? []) as {
          id: string
          reference_number: string
          title: string
          client_contact_id: string | null
          status: string
          matter_category: string
          docket_number: string | null
          opened_on: string | null
        }[],
      )
      return enriched as MatterRow[]
    },
  })

  const columns = useMemo(
    () => [
      columnHelper.display({
        id: 'matter',
        header: 'Matter',
        cell: ({ row }) => (
          <span className="font-medium text-midnight-navy">{formatMatterLabel(row.original)}</span>
        ),
      }),
      columnHelper.accessor('status', {
        header: 'Status',
        cell: (c) => <span className="capitalize">{String(c.getValue()).replaceAll('_', ' ')}</span>,
      }),
      columnHelper.accessor('docket_number', {
        header: 'Docket / case no.',
        cell: (c) => {
          const row = c.row.original
          return row.matter_category === 'litigation' ? (c.getValue() as string | null) ?? '—' : '—'
        },
      }),
      columnHelper.display({
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <Link
            to={`/app/${firmId}/matters/${row.original.id}/overview`}
            className="text-sm font-medium text-slate-teal hover:underline"
          >
            Open
          </Link>
        ),
      }),
    ],
    [firmId],
  )

  const filtered = useMemo(() => {
    let rows = query.data ?? []
    if (statusFilter !== 'all') rows = rows.filter((m) => m.status === statusFilter)
    const q = globalFilter.trim()
    if (q) rows = rows.filter((m) => matterMatchesSearch(m, q))
    return rows
  }, [query.data, statusFilter, globalFilter])

  const table = useLegacyTable({
    data: filtered,
    columns: columns as LegacyColumnDef<MatterRow>[],
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 15, pageIndex: 0 } },
  })

  return (
    <>
      <PageHeader
        title="Matters"
        description="Central register of legal matters for this firm."
        actions={
          <Button type="button" onClick={() => setCreateOpen(!showCreate)}>
            <Plus className="h-4 w-4" /> New matter
          </Button>
        }
      />

      {showCreate && firmId ? (
        <Card className="mb-6">
          <CardContent className="pt-6">
            <MatterCreateForm
              firmId={firmId}
              onCancel={() => setCreateOpen(false)}
              onCreated={async () => {
                setCreateOpen(false)
                await queryClient.invalidateQueries({ queryKey: ['matters', firmId] })
              }}
            />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="py-4">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative max-w-sm flex-1">
              <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input
                className="h-10 pl-9"
                placeholder="Search matter number, title, or client…"
                value={globalFilter}
                onChange={(e) => setGlobalFilter(e.target.value)}
              />
            </div>
            <select
              className="h-10 rounded-md border border-border bg-surface px-3 text-sm"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="on_hold">On hold</option>
              <option value="closed">Closed</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          {query.isLoading ? (
            <p className="text-sm text-muted">Loading matters…</p>
          ) : query.error ? (
            <Alert variant="error">{query.error.message}</Alert>
          ) : !query.data?.length ? (
            <EmptyState title="No matters" description="Create a matter or convert a cleared intake lead." />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    {table.getHeaderGroups().map((hg) => (
                      <tr key={hg.id} className="border-b border-border text-muted">
                        {hg.headers.map((h) => (
                          <th key={h.id} className="py-2 pr-4 font-medium">
                            {flexRender(h.column.columnDef.header, h.getContext())}
                          </th>
                        ))}
                      </tr>
                    ))}
                  </thead>
                  <tbody>
                    {table.getRowModel().rows.map((row) => (
                      <tr key={row.id} className="border-b border-border/70 hover:bg-warm-ivory/50">
                        {row.getVisibleCells().map((cell) => (
                          <td key={cell.id} className="py-3 pr-4">
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-4 flex items-center justify-between text-sm text-muted">
                <span>
                  Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount() || 1}
                </span>
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" size="sm" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}>
                    Previous
                  </Button>
                  <Button type="button" variant="ghost" size="sm" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </>
  )
}