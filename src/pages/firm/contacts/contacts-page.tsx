import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { flexRender } from '@tanstack/react-table'
import {
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  legacyCreateColumnHelper,
  useLegacyTable,
  type LegacyColumnDef,
} from '@tanstack/react-table/legacy'
import { PageHeader } from '@/components/layout/page-header'
import { EmptyState } from '@/components/layout/empty-state'
import { Alert } from '@/components/ui/alert'
import { SaveSuccessModal } from '@/components/ui/save-success-modal'
import { SAVE_SUCCESS, formatUserError } from '@/lib/user-messages'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useFirm } from '@/features/firms/firm-provider'
import { ContactCreateModal } from '@/features/contacts/contact-create-modal'
import { contactFormSchema, type ContactFormValues } from '@/lib/validations/contact'
import { supabase } from '@/lib/supabase'

type ContactRow = {
  id: string
  display_name: string
  email: string | null
  phone: string | null
  kind: string
  is_client: boolean
}

const col = legacyCreateColumnHelper<ContactRow>()

export function ContactsPage() {
  const { firmId } = useParams<{ firmId: string }>()
  const { hasPermission } = useFirm()
  const queryClient = useQueryClient()
  const [showCreate, setShowCreate] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [globalFilter, setGlobalFilter] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<{ title: string; message: string } | null>(null)

  const query = useQuery({
    queryKey: ['contacts', firmId],
    enabled: Boolean(firmId && hasPermission('contact.read')),
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('contacts')
        .select('id, display_name, email, phone, kind, is_client')
        .eq('firm_id', firmId!)
        .is('archived_at', null)
        .order('display_name')
      if (qErr) throw qErr
      return (data ?? []) as ContactRow[]
    },
  })

  const columns = useMemo(
    () => [
      col.accessor('display_name', { header: 'Name' }),
      col.accessor('kind', {
        header: 'Type',
        cell: (c) => <span className="capitalize">{String(c.getValue())}</span>,
      }),
      col.accessor('email', { header: 'Email' }),
      col.accessor('phone', { header: 'Phone' }),
      col.accessor('is_client', {
        header: 'Client',
        cell: (c) => (c.getValue() ? 'Yes' : 'No'),
      }),
      col.display({
        id: 'actions',
        header: '',
        cell: (c) => {
          const row = c.row.original
          return (
            <div className="flex justify-end gap-1">
              {hasPermission('contact.edit') ? (
                <Button type="button" size="sm" variant="ghost" onClick={() => openEdit(row)}>
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </Button>
              ) : null}
              {hasPermission('contact.archive') ? (
                <Button type="button" size="sm" variant="ghost" onClick={() => void archiveContact(row)}>
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </Button>
              ) : null}
            </div>
          )
        },
      }),
    ],
    [hasPermission],
  )

  const table = useLegacyTable({
    data: query.data ?? [],
    columns: columns as LegacyColumnDef<ContactRow>[],
    state: { globalFilter },
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 20, pageIndex: 0 } },
  })

  const form = useForm<ContactFormValues>({
    resolver: zodResolver(contactFormSchema),
    defaultValues: { kind: 'person', display_name: '', is_client: true },
  })

  const closeCreateModal = () => {
    setShowCreate(false)
    setEditId(null)
    setError(null)
    form.reset({ kind: 'person', display_name: '', is_client: true })
  }

  const openEdit = async (row: ContactRow) => {
    setEditId(row.id)
    const { data, error: qErr } = await supabase
      .from('contacts')
      .select('kind, display_name, email, phone, organization_name, job_title, is_client, notes, billing_currency')
      .eq('id', row.id)
      .single()
    if (qErr || !data) {
      setError(formatUserError(qErr, 'Could not load contact.'))
      return
    }
    form.reset({
      kind: (data.kind as ContactFormValues['kind']) ?? 'person',
      display_name: data.display_name ?? '',
      email: data.email ?? '',
      phone: data.phone ?? '',
      organization_name: data.organization_name ?? '',
      job_title: data.job_title ?? '',
      is_client: Boolean(data.is_client),
      notes: data.notes ?? '',
      billing_currency: data.billing_currency === 'USD' ? 'USD' : data.billing_currency === 'PHP' ? 'PHP' : undefined,
    })
    setShowCreate(true)
  }

  const archiveContact = async (row: ContactRow) => {
    if (!firmId || !window.confirm(`Archive ${row.display_name}? They will be hidden from the directory.`)) return
    const { error: upErr } = await supabase
      .from('contacts')
      .update({ archived_at: new Date().toISOString() })
      .eq('id', row.id)
      .eq('firm_id', firmId)
    if (upErr) setError(formatUserError(upErr, 'Could not archive contact.'))
    else await queryClient.invalidateQueries({ queryKey: ['contacts', firmId] })
  }

  const onCreate = form.handleSubmit(async (values) => {
    if (!firmId) return
    setError(null)
    const { data: user } = await supabase.auth.getUser()
    const payload = {
      kind: values.kind,
      display_name: values.display_name.trim(),
      email: values.email?.trim() || null,
      phone: values.phone?.trim() || null,
      organization_name: values.organization_name?.trim() || null,
      job_title: values.job_title?.trim() || null,
      is_client: values.is_client,
      notes: values.notes?.trim() || null,
      billing_currency: values.billing_currency ?? null,
    }
    const insErr = editId
      ? (
          await supabase.from('contacts').update(payload).eq('id', editId).eq('firm_id', firmId)
        ).error
      : (
          await supabase.from('contacts').insert({ ...payload, firm_id: firmId, created_by: user.user?.id })
        ).error
    if (insErr) {
      setError(formatUserError(insErr, 'Could not save this contact. Check the details and try again.'))
      return
    }
    closeCreateModal()
    setSuccess(SAVE_SUCCESS.contactSaved(values.display_name.trim()))
    await queryClient.invalidateQueries({ queryKey: ['contacts', firmId] })
  })

  useEffect(() => {
    if (!showCreate) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCreateModal()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showCreate])

  if (!hasPermission('contact.read')) {
    return <Alert variant="warning">You do not have permission to view contacts.</Alert>
  }

  return (
    <>
      <PageHeader
        title="Clients & Contacts"
        description="Directory of people and organizations for matters and intake."
        actions={
          hasPermission('contact.create') ? (
            <Button type="button" onClick={() => setShowCreate(true)}>
              <Plus className="h-4 w-4" /> New contact
            </Button>
          ) : null
        }
      />

      <SaveSuccessModal
        open={Boolean(success)}
        title={success?.title ?? ''}
        message={success?.message}
        onClose={() => setSuccess(null)}
      />

      <ContactCreateModal
        open={showCreate}
        error={error}
        form={form}
        onSubmit={onCreate}
        onClose={closeCreateModal}
        title={editId ? 'Edit contact' : 'New contact'}
        submitLabel={editId ? 'Save changes' : 'Save contact'}
      />

      <Card>
        <CardContent className="py-4">
          <ContactsSearch globalFilter={globalFilter} setGlobalFilter={setGlobalFilter} />
          {query.isLoading ? (
            <p className="text-sm text-muted">Loading…</p>
          ) : query.error ? (
            <Alert variant="error">{formatUserError(query.error)}</Alert>
          ) : !query.data?.length ? (
            <EmptyState title="No contacts" description="Add contacts for matters and intake." />
          ) : (
            <DataTable table={table} />
          )}
        </CardContent>
      </Card>
    </>
  )
}

function ContactsSearch({
  globalFilter,
  setGlobalFilter,
}: {
  globalFilter: string
  setGlobalFilter: (v: string) => void
}) {
  return (
    <div className="relative mb-4 max-w-sm">
      <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
      <Input
        className="h-10 pl-9"
        placeholder="Search name, email…"
        value={globalFilter}
        onChange={(e) => setGlobalFilter(e.target.value)}
      />
    </div>
  )
}

function DataTable({ table }: { table: ReturnType<typeof useLegacyTable<ContactRow>> }) {
  return (
    <>
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-sm">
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
            <tr key={row.id} className="border-b border-border/70">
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
  )
}