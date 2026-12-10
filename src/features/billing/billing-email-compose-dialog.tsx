import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Paperclip } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { supabase } from '@/lib/supabase'
import {
  previewBillingStatementEmail,
  previewClientInvoiceEmail,
  type BillingComposeEmailKind,
} from '@/features/billing/billing-email-api'
import type { InvoiceRecipient } from '@/features/billing/invoice-recipient-dialog'
import { cn } from '@/lib/utils'

function recipientSubtitle(r: InvoiceRecipient): string | null {
  if (r.recipient_type === 'contact_person') {
    const parts = [r.job_title, r.parent_contact_name].filter(Boolean)
    return parts.length ? parts.join(' · ') : null
  }
  if (r.is_primary) return 'Primary client'
  if (r.party_role) return r.party_role.replaceAll('_', ' ')
  return null
}

export function BillingEmailComposeDialog({
  open,
  firmId,
  invoiceId,
  billingRef,
  initialKind = 'billing_statement',
  onCancel,
  onSend,
}: {
  open: boolean
  firmId: string
  invoiceId: string
  billingRef?: string | null
  initialKind?: BillingComposeEmailKind
  onCancel: () => void
  onSend: (payload: {
    kind: BillingComposeEmailKind
    recipientIds: string[]
    subject: string
    bodyText: string
  }) => Promise<void>
}) {
  const [emailKind, setEmailKind] = useState<BillingComposeEmailKind>(initialKind)
  const [rows, setRows] = useState<InvoiceRecipient[]>([])
  const [contactsMissingEmail, setContactsMissingEmail] = useState<string[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [subject, setSubject] = useState('')
  const [bodyText, setBodyText] = useState('')
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [loadingPreview, setLoadingPreview] = useState(false)

  useEffect(() => {
    if (open) setEmailKind(initialKind)
  }, [open, initialKind])

  useEffect(() => {
    if (!open || !invoiceId) return
    void (async () => {
      setLoadErr(null)
      const { data, error } = await supabase.rpc('list_invoice_email_recipients', {
        p_firm_id: firmId,
        p_invoice_id: invoiceId,
      })
      if (error) {
        setLoadErr(error.message)
        setRows([])
        return
      }
      const list = (data ?? []) as InvoiceRecipient[]
      setRows(list)
      setSelected(new Set(list.filter((r) => r.default_selected).map((r) => r.recipient_id)))

      if (list.length === 0) {
        setContactsMissingEmail([])
        const { data: inv } = await supabase
          .from('invoices')
          .select('matter_id')
          .eq('id', invoiceId)
          .eq('firm_id', firmId)
          .maybeSingle()
        if (!inv?.matter_id) return
        const { data: parties } = await supabase
          .from('matter_parties')
          .select('contacts(display_name, email)')
          .eq('matter_id', inv.matter_id)
          .eq('firm_id', firmId)
        const names = new Set<string>()
        for (const p of parties ?? []) {
          const c = p.contacts as { display_name?: string; email?: string | null } | null
          if (c?.display_name && !(c.email?.trim())) names.add(c.display_name)
        }
        setContactsMissingEmail([...names])
      }
    })()
  }, [open, firmId, invoiceId])

  useEffect(() => {
    if (!open || !invoiceId) return
    void (async () => {
      setLoadingPreview(true)
      setLoadErr(null)
      try {
        const preview =
          emailKind === 'client_paid'
            ? await previewClientInvoiceEmail(firmId, invoiceId)
            : await previewBillingStatementEmail(firmId, invoiceId)
        setSubject(preview.subject?.trim() ?? '')
        setBodyText(preview.body_text?.trim() ?? '')
      } catch (e: unknown) {
        setLoadErr(e instanceof Error ? e.message : 'Could not load email template.')
      } finally {
        setLoadingPreview(false)
      }
    })()
  }, [open, firmId, invoiceId, emailKind])

  if (!open) return null

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const canSend =
    selected.size > 0 && subject.trim().length > 0 && bodyText.trim().length > 0 && rows.length > 0 && !loadingPreview

  const attachmentLabel =
    emailKind === 'client_paid'
      ? 'Invoice / receipt (same file as Receipt PDF)'
      : 'Billing statement (same file as Billing PDF)'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-midnight-navy/50 p-4"
      role="dialog"
      aria-modal
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border bg-surface p-5 shadow-(--shadow-elevated)">
        <h3 className="text-lg font-semibold text-midnight-navy">Compose client email</h3>
        {billingRef ? (
          <p className="mt-1 text-sm font-medium text-midnight-navy">Billing: {billingRef}</p>
        ) : null}
        <p className="mt-1 text-sm text-muted">
          Choose the email type, edit subject and message, then send. Use {'{{client_name}}'} to personalize.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2">
          {(
            [
              { id: 'billing_statement' as const, label: 'Send billing email' },
              { id: 'client_paid' as const, label: 'Client paid email' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setEmailKind(opt.id)}
              className={cn(
                'rounded-lg border px-3 py-2.5 text-left text-sm transition-colors',
                emailKind === opt.id
                  ? 'border-slate-teal bg-slate-teal/10 font-medium text-midnight-navy ring-1 ring-slate-teal/30'
                  : 'border-border bg-warm-ivory/30 text-muted hover:border-slate-teal/40',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {emailKind === 'client_paid' ? (
          <p className="mt-2 text-xs text-muted">
            Attaches the same printable document as Receipt PDF. If payment is not recorded yet, we record paid and
            issue the invoice when you send. Recipients can open the attachment in a browser and use Print → Save as PDF.
          </p>
        ) : (
          <p className="mt-2 text-xs text-muted">
            Attaches the same printable document as Billing PDF (not a separate layout). Open in a browser; use Print →
            Save as PDF if you need a PDF file.
          </p>
        )}

        {loadErr ? <p className="mt-3 text-sm text-destructive">{loadErr}</p> : null}

        <div className="mt-4 space-y-4">
          <div>
            <Label htmlFor="billing-email-subject">Subject</Label>
            <Input
              id="billing-email-subject"
              className="mt-1"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              disabled={loadingPreview}
            />
          </div>
          <div>
            <Label htmlFor="billing-email-body">Message</Label>
            <textarea
              id="billing-email-body"
              className="mt-1 min-h-[140px] w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              disabled={loadingPreview}
            />
          </div>
          <p className="flex items-center gap-2 text-xs text-muted">
            <Paperclip className="h-3.5 w-3.5 shrink-0" aria-hidden />
            Attachment: {attachmentLabel}
          </p>

          <div>
            <p className="text-sm font-medium text-midnight-navy">Recipients</p>
            <ul className="mt-2 max-h-40 space-y-2 overflow-y-auto">
              {rows.length === 0 ? (
                <li className="text-sm text-muted">
                  No client emails on this matter.
                  {contactsMissingEmail.length > 0 ? (
                    <>
                      {' '}
                      Add an email for{' '}
                      <span className="font-medium text-midnight-navy">{contactsMissingEmail.join(', ')}</span> under{' '}
                      <Link to="/firm/contacts" className="text-slate-teal underline" onClick={onCancel}>
                        Clients &amp; Contacts
                      </Link>
                      .
                    </>
                  ) : null}
                </li>
              ) : (
                rows.map((r) => {
                  const subtitle = recipientSubtitle(r)
                  return (
                    <li key={r.recipient_id}>
                      <label className="flex cursor-pointer items-start gap-2 rounded-md border border-border/70 px-3 py-2 text-sm">
                        <input
                          type="checkbox"
                          className="mt-0.5 size-4 accent-midnight-navy"
                          checked={selected.has(r.recipient_id)}
                          onChange={() => toggle(r.recipient_id)}
                        />
                        <span className="min-w-0">
                          <span className="font-medium text-midnight-navy">{r.display_name}</span>
                          <span className="block truncate text-xs text-muted">{r.email}</span>
                          {subtitle ? <span className="text-xs text-slate-teal capitalize">{subtitle}</span> : null}
                        </span>
                      </label>
                    </li>
                  )
                })
              )}
            </ul>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={busy || !canSend}
            onClick={() => {
              setBusy(true)
              void onSend({
                kind: emailKind,
                recipientIds: [...selected],
                subject: subject.trim(),
                bodyText: bodyText.trim(),
              }).finally(() => setBusy(false))
            }}
          >
            Send email
          </Button>
        </div>
      </div>
    </div>
  )
}