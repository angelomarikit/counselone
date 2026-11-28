import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { AppLoader } from '@/components/layout/app-loader'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SaveSuccessModal } from '@/components/ui/save-success-modal'
import {
  accountTypeLabel,
  billingStatusLabel,
  type PlatformFirmListRow,
} from '@/features/platform/platform-firm-types'
import { formatPhp } from '@/features/platform/platform-billing-types'
import { supabase } from '@/lib/supabase'
import { anyQueryError, anyQueryLoading } from '@/lib/query-ui'
import { formatUserError } from '@/lib/user-messages'

export function PlatformSubscriptionsPage({ embedded = false }: { embedded?: boolean }) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<{ title: string; message: string } | null>(null)
  const [invoiceFirmId, setInvoiceFirmId] = useState<string | null>(null)
  const [dueDate, setDueDate] = useState('')
  const [email, setEmail] = useState('')

  const firmsQuery = useQuery({
    queryKey: ['platform-firms', 'subscriptions'],
    queryFn: async () => {
      const { data, error: qErr } = await supabase.rpc('platform_list_firms', { p_limit: 200, p_offset: 0 })
      if (qErr) throw qErr
      return (data ?? []) as PlatformFirmListRow[]
    },
  })

  const invoicesQuery = useQuery({
    queryKey: ['platform-invoices', 'recent'],
    queryFn: async () => {
      const { data, error: qErr } = await supabase.rpc('platform_list_invoices', { p_limit: 50 })
      if (qErr) throw qErr
      return data ?? []
    },
  })

  const selectedFirm = (firmsQuery.data ?? []).find((f) => f.firm_id === invoiceFirmId)

  const createAndSend = async () => {
    if (!invoiceFirmId || !dueDate) {
      setError('Choose a firm and due date.')
      return
    }
    setError(null)
    const { data: id, error: cErr } = await supabase.rpc('platform_create_invoice', {
      p_firm_id: invoiceFirmId,
      p_due_date: dueDate,
      p_period_label: `Subscription · ${new Date().toLocaleString('default', { month: 'long', year: 'numeric' })}`,
    })
    if (cErr) {
      setError(formatUserError(cErr, 'Could not create the invoice.'))
      return
    }
    if (email.trim() && id) {
      const { error: sErr } = await supabase.rpc('platform_send_invoice', {
        p_invoice_id: id as string,
        p_sent_to_email: email.trim(),
      })
      if (sErr) {
        setError(formatUserError(sErr, 'Invoice saved as draft but could not be marked sent.'))
        return
      }
    }
    setInvoiceFirmId(null)
    setDueDate('')
    setEmail('')
    setSuccess({
      title: email.trim() ? 'Invoice sent' : 'Invoice created',
      message: email.trim()
        ? 'The firm invoice is recorded as sent.'
        : 'Draft invoice created — finish sending from the Invoices page.',
    })
    await queryClient.invalidateQueries({ queryKey: ['platform-invoices'] })
    await queryClient.invalidateQueries({ queryKey: ['platform-dashboard-metrics'] })
  }

  const loading = anyQueryLoading(firmsQuery, invoicesQuery)
  const loadError = anyQueryError(firmsQuery, invoicesQuery)

  if (loading) {
    return <AppLoader variant="content" label="Loading firm subscriptions…" />
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <SaveSuccessModal
        open={Boolean(success)}
        title={success?.title ?? ''}
        message={success?.message}
        onClose={() => setSuccess(null)}
      />

      {!embedded ? (
        <div>
          <h1 className="text-2xl font-semibold text-midnight-navy">Firm subscriptions</h1>
          <p className="text-sm text-muted">Billing profiles, monthly amounts, and manual subscription invoices.</p>
        </div>
      ) : null}

      {error ? <Alert variant="error">{error}</Alert> : null}
      {loadError ? (
        <Alert variant="error">{formatUserError(loadError, 'Could not load subscription data.')}</Alert>
      ) : null}

      <Card>
        <CardHeader className="border-b border-border">
          <CardTitle className="text-base">Active billing profiles</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-warm-ivory/50 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3 text-left">Firm</th>
                  <th className="px-4 py-3 text-left">Plan</th>
                  <th className="px-4 py-3 text-left">Billing</th>
                  <th className="px-4 py-3 text-left">Monthly</th>
                  <th className="px-4 py-3 text-left">Seats</th>
                  <th className="px-4 py-3 text-left">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(firmsQuery.data ?? []).map((row) => (
                  <tr key={row.firm_id}>
                    <td className="px-4 py-3">
                      <Link to={`/platform/firms/${row.firm_id}`} className="font-medium text-slate-teal hover:underline">
                        {row.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{accountTypeLabel(row.account_type)}</td>
                    <td className="px-4 py-3">{billingStatusLabel(row.billing_status)}</td>
                    <td className="px-4 py-3">{formatPhp(Number(row.monthly_amount_php))}</td>
                    <td className="px-4 py-3">
                      {row.active_member_count} / {row.seat_limit}
                    </td>
                    <td className="px-4 py-3">
                      <Button type="button" size="sm" variant="secondary" onClick={() => setInvoiceFirmId(row.firm_id)}>
                        Send invoice
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b border-border">
          <CardTitle className="text-base">Recent platform invoices</CardTitle>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-border">
          {(invoicesQuery.data ?? []).slice(0, 12).map((inv) => (
            <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <span className="font-mono text-xs">{inv.invoice_number}</span>
              <span>{inv.firm_name}</span>
              <span>{formatPhp(Number(inv.amount_php))}</span>
              <span className="capitalize text-muted">{inv.status}</span>
              {inv.sent_at ? <span className="text-xs text-muted">Sent to {inv.sent_to_email ?? '—'}</span> : null}
            </div>
          ))}
          {!invoicesQuery.data?.length ? <p className="p-4 text-sm text-muted">No invoices yet.</p> : null}
        </CardContent>
      </Card>

      {invoiceFirmId && selectedFirm ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Invoice for {selectedFirm.name}</CardTitle>
          </CardHeader>
          <CardContent className="grid max-w-lg gap-4">
            <p className="text-sm text-muted">
              Default amount: {formatPhp(Number(selectedFirm.monthly_amount_php))} (from subscription profile).
            </p>
            <div className="space-y-1.5">
              <Label>Due date</Label>
              <Input type="date" className="h-11" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Firm contact email (optional)</Label>
              <Input
                type="email"
                className="h-11"
                placeholder="Marks invoice as sent"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button type="button" onClick={() => void createAndSend()}>
                {email.trim() ? 'Create & send' : 'Create draft'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setInvoiceFirmId(null)}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}