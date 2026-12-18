import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Calendar, FileText, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { ClientCalendarSummary } from '@/features/calendar/client-calendar-summary'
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { DocumentLibrary } from '@/features/documents/document-library'
import { Input } from '@/components/ui/input'
import { ContactCreateModal } from '@/features/contacts/contact-create-modal'
import { contactFormSchema, parseContactHourlyRate, type ContactFormValues } from '@/lib/validations/contact'
import { clearSessionFormDraft, useSessionFormDraft } from '@/lib/use-session-form-draft'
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
  const queryClient = useQueryClient()
  const [showCreate, setShowCreate] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [globalFilter, setGlobalFilter] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<{ title: string; message: string } | null>(null)
  const [docsContact, setDocsContact] = useState<ContactRow | null>(null)
  const [calendarContact, setCalendarContact] = useState<ContactRow | null>(null)

  const query = useQuery({
    queryKey: ['contacts', firmId],
    enabled: Boolean(firmId),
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
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setCalendarContact(row)
                  setDocsContact(null)
                }}
              >
                <Calendar className="h-3.5 w-3.5" /> Calendar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDocsContact(row)
                  setCalendarContact(null)
                }}
              >
                <FileText className="h-3.5 w-3.5" /> Documents
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => openEdit(row)}>
                <Pencil className="h-3.5 w-3.5" /> Edit
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => void archiveContact(row)}>
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
            </div>
          )
        },
      }),
    ],
    [],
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
    defaultValues: { kind: 'person', display_name: '', is_client: true, persons: [] },
  })

  const contactDraftKey = firmId ? `contact-create:${firmId}` : 'contact-create'
  useSessionFormDraft(contactDraftKey, form, showCreate && !editId)

  const closeCreateModal = () => {
    setShowCreate(false)
    setEditId(null)
    setError(null)
    form.reset({ kind: 'person', display_name: '', is_client: true, persons: [] })
  }

  const openEdit = async (row: ContactRow) => {
    setEditId(row.id)
    const { data, error: qErr } = await supabase
      .from('contacts')
      .select(
        'kind, display_name, email, phone, organization_name, job_title, is_client, notes, billing_currency, default_hourly_rate',
      )
      .eq('id', row.id)
      .single()
    if (qErr || !data) {
      setError(formatUserError(qErr, 'Could not load contact.'))
      return
    }
    const { data: personRows } = await supabase
      .from('contact_persons')
      .select('id, full_name, email, phone, job_title, receives_invoices')
      .eq('contact_id', row.id)
      .order('created_at')
    form.reset({
      persons: (personRows ?? []).map((p) => ({
        id: p.id,
        full_name: p.full_name,
        email: p.email ?? '',
        phone: p.phone ?? '',
        job_title: p.job_title ?? '',
        receives_invoices: p.receives_invoices,
      })),
      kind: (data.kind as ContactFormValues['kind']) ?? 'person',
      display_name: data.display_name ?? '',
      email: data.email ?? '',
      phone: data.phone ?? '',
      organization_name: data.organization_name ?? '',
      job_title: data.job_title ?? '',
      is_client: Boolean(data.is_client),
      notes: data.notes ?? '',
      billing_currency: data.billing_currency === 'USD' ? 'USD' : data.billing_currency === 'PHP' ? 'PHP' : undefined,
      default_hourly_rate:
        data.default_hourly_rate != null && Number(data.default_hourly_rate) > 0
          ? String(data.default_hourly_rate)
          : undefined,
    })
    setShowCreate(true)
  }

  const archiveContact = async (row: ContactRow) => {
    if (!firmId || !window.confirm(`Delete ${row.display_name}? They will be removed from the directory. Existing invoices and matters keep their history.`)) return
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
    const personsForSave = (values.persons ?? []).filter((p) => p.full_name.trim())
    let billingEmail = values.email?.trim() || null
    if (!billingEmail) {
      const fromPerson = personsForSave.find((p) => p.receives_invoices && p.email?.trim())
      if (fromPerson?.email?.trim()) billingEmail = fromPerson.email.trim()
    }
    const enteredHourlyRate = parseContactHourlyRate(values.default_hourly_rate)
    const payload: Record<string, unknown> = {
      kind: values.kind,
      display_name: values.display_name.trim(),
      email: billingEmail,
      phone: values.phone?.trim() || null,
      organization_name: values.organization_name?.trim() || null,
      job_title: values.job_title?.trim() || null,
      is_client: values.is_client,
      notes: values.notes?.trim() || null,
    }
    if (enteredHourlyRate != null) payload.default_hourly_rate = enteredHourlyRate
    if (values.is_client) {
      payload.billing_currency = values.billing_currency ?? null
    }
    let contactId = editId
    let insErr: { message: string } | null = null
    if (editId) {
      const upd = await supabase
        .from('contacts')
        .update(payload as import('@/types/database').Database['public']['Tables']['contacts']['Update'])
        .eq('id', editId)
        .eq('firm_id', firmId)
        .select('id, default_hourly_rate, billing_currency')
        .single()
      insErr = upd.error
      if (upd.error?.message?.includes('default_hourly_rate')) {
        setError(
          'Could not save the hourly rate column. Apply migration 20261218160000_client_hourly_rate_time_billing.sql on Supabase.',
        )
        return
      }
      if (
        enteredHourlyRate != null &&
        upd.data &&
        (upd.data.default_hourly_rate == null || Number(upd.data.default_hourly_rate) !== enteredHourlyRate)
      ) {
        setError(
          'Contact was updated but the hourly rate was not stored. Confirm migration 20261218160000_client_hourly_rate_time_billing.sql is applied on Supabase, then save the rate again.',
        )
        return
      }
    } else {
      const res = await supabase
        .from('contacts')
        .insert({
          ...(payload as import('@/types/database').Database['public']['Tables']['contacts']['Insert']),
          firm_id: firmId,
          created_by: user.user?.id,
        })
        .select('id, default_hourly_rate, billing_currency')
        .single()
      insErr = res.error
      if (res.error?.message?.includes('default_hourly_rate')) {
        setError(
          'Could not save the hourly rate column. Apply migration 20261218160000_client_hourly_rate_time_billing.sql on Supabase.',
        )
        return
      }
      contactId = res.data?.id ?? null
      if (
        contactId &&
        enteredHourlyRate != null &&
        (res.data?.default_hourly_rate == null || Number(res.data.default_hourly_rate) !== enteredHourlyRate)
      ) {
        setError(
          'Contact was created but the hourly rate was not stored. Confirm migration 20261218160000_client_hourly_rate_time_billing.sql is applied on Supabase, then edit the contact and save the rate again.',
        )
        return
      }
    }
    if (insErr || !contactId) {
      setError(formatUserError(insErr, 'Could not save this contact. Check the details and try again.'))
      return
    }

    const persons = personsForSave
    const keepIds = persons.map((p) => p.id).filter((id): id is string => Boolean(id))
    if (editId) {
      const { data: existing } = await supabase.from('contact_persons').select('id').eq('contact_id', contactId)
      const removeIds = (existing ?? []).map((r) => r.id).filter((id) => !keepIds.includes(id))
      if (removeIds.length) {
        const { error: delErr } = await supabase.from('contact_persons').delete().in('id', removeIds)
        if (delErr) {
          setError(formatUserError(delErr, 'Could not remove a contact person.'))
          return
        }
      }
    }
    for (const p of persons) {
      const personPayload = {
        full_name: p.full_name.trim(),
        email: p.email?.trim() || null,
        phone: p.phone?.trim() || null,
        job_title: p.job_title?.trim() || null,
        receives_invoices: p.receives_invoices,
      }
      const { error: pErr } = p.id
        ? await supabase.from('contact_persons').update(personPayload).eq('id', p.id)
        : await supabase.from('contact_persons').insert({ ...personPayload, firm_id: firmId, contact_id: contactId })
      if (pErr) {
        setError(formatUserError(pErr, 'Contact saved, but a contact person could not be saved.'))
        return
      }
    }
    if (!editId) clearSessionFormDraft(contactDraftKey)
    closeCreateModal()
    setSuccess(SAVE_SUCCESS.contactSaved(values.display_name.trim()))
    await queryClient.invalidateQueries({ queryKey: ['contacts', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['matter-client-billing', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['billing-client-options', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['billing-matter-options', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['time-matter-options', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['manual-billing-matters', firmId] })
  })

  useEffect(() => {
    if (!showCreate) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCreateModal()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showCreate])

  return (
    <>
      <PageHeader
        title="Clients & Contacts"
        description="Directory of people and organizations for matters and intake."
        actions={
          <Button type="button" onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4" /> New contact
          </Button>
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

      {calendarContact && firmId ? (
        <Card className="mb-6">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-lg">Calendar — {calendarContact.display_name}</CardTitle>
            <Button type="button" size="sm" variant="ghost" onClick={() => setCalendarContact(null)}>
              Close
            </Button>
          </CardHeader>
          <CardContent>
            <ClientCalendarSummary firmId={firmId} contactId={calendarContact.id} contactName={calendarContact.display_name} />
          </CardContent>
        </Card>
      ) : null}

      {docsContact && firmId ? (
        <Card className="mb-6">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-lg">Documents — {docsContact.display_name}</CardTitle>
            <Button type="button" size="sm" variant="ghost" onClick={() => setDocsContact(null)}>
              Close
            </Button>
          </CardHeader>
          <CardContent>
            <DocumentLibrary
              firmId={firmId}
              contactId={docsContact.id}
              title="Client documents"
            />
          </CardContent>
        </Card>
      ) : null}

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