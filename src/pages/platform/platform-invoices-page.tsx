import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { AppLoader } from '@/components/layout/app-loader'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SaveSuccessModal } from '@/components/ui/save-success-modal'
import { Select } from '@/components/ui/select'
import { formatPhp } from '@/features/platform/platform-billing-types'
import type { PlatformFirmListRow } from '@/features/platform/platform-firm-types'
import { supabase } from '@/lib/supabase'
import { anyQueryLoading, showQueryError } from '@/lib/query-ui'
import { formatUserError } from '@/lib/user-messages'
import type { PlatformInvoiceStatus } from '@/types/database'

type InvoiceRow = {
  id: string
  firm_id: string
  firm_name: string
  invoice_number: string
  amount_php: number
  due_date: string
  status: PlatformInvoiceStatus
  sent_to_email: string | null
  sent_at: string | null
  period_label: string | null
}

export function PlatformInvoicesPage({ embedded = false }: { embedded?: boolean }) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<{ title: string; message: string } | null>(null)
  const [statusFilter, setStatusFilter] = useState<PlatformInvoiceStatus | 'all'>('all')
  const [showCreate, setShowCreate] = useState(false)
  const [firmId, setFirmId] = useState('')
  const [amount, setAmount] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [periodLabel, setPeriodLabel] = useState('')
  const [sendEmail, setSendEmail] = useState('')
  const [sendInvoiceId, setSendInvoiceId] = useState<string | null>(null)

  const firmsQuery = useQuery({
    queryKey: ['platform-firms', 'invoice-form'],
    queryFn: async () => {
      const { data, error: qErr } = await supabase.rpc('platform_list_firms', { p_limit: 200, p_offset: 0 })
      if (qErr) throw qErr
      return (data ?? []) as PlatformFirmListRow[]
    },
  })

  const invoicesQuery = useQuery({
    queryKey: ['platform-invoices', statusFilter],
    queryFn: async () => {
      const { data, error: qErr } = await supabase.rpc('platform_list_invoices', {
        p_status: statusFilter === 'all' ? undefined : statusFilter,
        p_limit: 200,
      })
      if (qErr) throw qErr
      return (data ?? []) as InvoiceRow[]
    },
  })

  const createInvoice = async () => {
    if (!firmId || !dueDate) {
      setError('Select a firm and due date.')
      return
    }
    setError(null)
    const { error: cErr } = await supabase.rpc('platform_create_invoice', {
      p_firm_id: firmId,
      p_amount_php: amount ? Number(amount) : undefined,
      p_due_date: dueDate,
      p_period_label: periodLabel || undefined,
    })
    if (cErr) {
      setError(formatUserError(cErr, 'Could not create the invoice.'))
      return
    }
    setShowCreate(false)
    setSuccess({ title: 'Invoice created', message: 'The invoice was saved as a draft. Send it when ready.' })
    await queryClient.invalidateQueries({ queryKey: ['platform-invoices'] })
    await queryClient.invalidateQueries({ queryKey: ['platform-dashboard-metrics'] })
  }

  const sendInvoice = async () => {
    if (!sendInvoiceId || !sendEmail.trim()) {
      setError('Enter the recipient email.')
      return
    }
    setError(null)
    const { error: sErr } = await supabase.rpc('platform_send_invoice', {
      p_invoice_id: sendInvoiceId,
      p_sent_to_email: sendEmail.trim(),
    })
    if (sErr) {
      setError(formatUserError(sErr, 'Could not mark this invoice as sent.'))
      return
    }
    setSendInvoiceId(null)
    setSendEmail('')
    setSuccess({
      title: 'Invoice sent',
      message: 'The invoice is marked as sent. Automated email delivery will connect in a later release.',
    })
    await queryClient.invalidateQueries({ queryKey: ['platform-invoices'] })
  }

  const markPaid = async (invoiceId: string) => {
    setError(null)
    const { error: pErr } = await supabase.rpc('platform_mark_invoice_paid', { p_invoice_id: invoiceId })
    if (pErr) setError(formatUserError(pErr, 'Could not record payment.'))
    else {
      setSuccess({ title: 'Payment recorded', message: 'This invoice is marked as paid.' })
      await queryClient.invalidateQueries({ queryKey: ['platform-invoices'] })
      await queryClient.invalidateQueries({ queryKey: ['platform-dashboard-metrics'] })
    }
  }

  if (anyQueryLoading(invoicesQuery, firmsQuery)) {
    return <AppLoader variant="content" label="Loading invoices…" />
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <SaveSuccessModal
        open={Boolean(success)}
        title={success?.title ?? ''}
        message={success?.message}
        onClose={() => setSuccess(null)}
      />

      <div className="flex flex-wrap items-end justify-between gap-4">
        {!embedded ? (
          <div>
            <h1 className="text-2xl font-semibold text-midnight-navy">Invoices</h1>
            <p className="text-sm text-muted">Create, send, and track platform subscription invoices.</p>
          </div>
        ) : (
          <p className="text-sm text-muted">Create, send, and verify subscription invoices to registered firms.</p>
        )}
        <Button type="button" onClick={() => setShowCreate(true)}>
          New invoice
        </Button>
      </div>

      {error ? <Alert variant="error">{error}</Alert> : null}
      {showQueryError(invoicesQuery) ? (
        <Alert variant="error">{formatUserError(invoicesQuery.error)}</Alert>
      ) : null}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-border">
          <CardTitle className="text-base">All invoices</CardTitle>
          <Select
            className="h-9 w-40"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as PlatformInvoiceStatus | 'all')}
          >
            <option value="all">All statuses</option>
            <option value="draft">Draft</option>
            <option value="sent">Sent</option>
            <option value="paid">Paid</option>
            <option value="void">Void</option>
          </Select>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-border bg-warm-ivory/50 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3">Number</th>
                  <th className="px-4 py-3">Firm</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Due</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {invoicesQuery.isLoading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-muted">
                      Loading…
                    </td>
                  </tr>
                ) : (invoicesQuery.data ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-muted">
                      No invoices yet.
                    </td>
                  </tr>
                ) : (
                  (invoicesQuery.data ?? []).map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-4 py-3 font-mono text-xs">{inv.invoice_number}</td>
                      <td className="px-4 py-3">
                        <Link to={`/platform/firms/${inv.firm_id}`} className="text-slate-teal hover:underline">
                          {inv.firm_name}
                        </Link>
                      </td>
                      <td className="px-4 py-3">{formatPhp(Number(inv.amount_php))}</td>
                      <td className="px-4 py-3">{inv.due_date}</td>
                      <td className="px-4 py-3">
                        <Badge className="capitalize">{inv.status}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          {inv.status === 'draft' ? (
                            <Button type="button" size="sm" variant="secondary" onClick={() => setSendInvoiceId(inv.id)}>
                              Send
                            </Button>
                          ) : null}
                          {inv.status === 'sent' ? (
                            <Button type="button" size="sm" onClick={() => void markPaid(inv.id)}>
                              Mark paid
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {showCreate ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">New invoice</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Firm">
              <Select className="h-11 w-full" value={firmId} onChange={(e) => setFirmId(e.target.value)}>
                <option value="">Select firm…</option>
                {(firmsQuery.data ?? []).map((f) => (
                  <option key={f.firm_id} value={f.firm_id}>
                    {f.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Amount (PHP, optional)">
              <Input className="h-11" type="number" placeholder="Uses subscription default" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field label="Due date">
              <Input className="h-11" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </Field>
            <Field label="Period label">
              <Input className="h-11" placeholder="e.g. November 2026" value={periodLabel} onChange={(e) => setPeriodLabel(e.target.value)} />
            </Field>
            <div className="flex gap-2 sm:col-span-2">
              <Button type="button" onClick={() => void createInvoice()}>
                Save draft
              </Button>
              <Button type="button" variant="ghost" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {sendInvoiceId ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Send invoice</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 max-w-md">
            <Field label="Recipient email">
              <Input type="email" className="h-11" value={sendEmail} onChange={(e) => setSendEmail(e.target.value)} />
            </Field>
            <div className="flex gap-2">
              <Button type="button" onClick={() => void sendInvoice()}>
                Confirm sent
              </Button>
              <Button type="button" variant="ghost" onClick={() => setSendInvoiceId(null)}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  )
}