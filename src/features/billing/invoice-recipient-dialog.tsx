import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabase'

export type InvoiceRecipient = {
  recipient_id: string
  recipient_type: 'contact' | 'contact_person'
  contact_id: string
  display_name: string
  email: string
  parent_contact_name: string | null
  job_title: string | null
  is_primary: boolean
  party_role: string | null
  default_selected: boolean
}

function recipientSubtitle(r: InvoiceRecipient): string | null {
  if (r.recipient_type === 'contact_person') {
    const parts = [r.job_title, r.parent_contact_name].filter(Boolean)
    return parts.length ? parts.join(' · ') : null
  }
  if (r.is_primary) return 'Primary client'
  if (r.party_role) return r.party_role.replaceAll('_', ' ')
  return null
}

export function InvoiceRecipientDialog({
  open,
  firmId,
  invoiceId,
  title,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  open: boolean
  firmId: string
  invoiceId: string
  title: string
  confirmLabel: string
  onCancel: () => void
  /** Receives recipient ids (contact ids and contact person ids). */
  onConfirm: (recipientIds: string[]) => void | Promise<void>
}) {
  const [rows, setRows] = useState<InvoiceRecipient[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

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
    })()
  }, [open, firmId, invoiceId])

  if (!open) return null

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.recipient_id))

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-midnight-navy/50 p-4"
      role="dialog"
      aria-modal
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-border bg-surface p-5 shadow-(--shadow-elevated)">
        <h3 className="text-lg font-semibold text-midnight-navy">{title}</h3>
        <p className="mt-1 text-sm text-muted">Tick everyone who should receive this invoice by email.</p>
        {loadErr ? <p className="mt-3 text-sm text-destructive">{loadErr}</p> : null}
        {rows.length > 1 ? (
          <button
            type="button"
            className="mt-3 text-xs font-medium text-slate-teal underline"
            onClick={() => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.recipient_id)))}
          >
            {allSelected ? 'Clear all' : 'Select all'}
          </button>
        ) : null}
        <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto">
          {rows.length === 0 ? (
            <li className="text-sm text-muted">
              No contacts with an email on this invoice. Add an email or contact persons under Clients &amp; Contacts.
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
        <p className="mt-3 text-xs text-muted">
          {selected.size} recipient{selected.size === 1 ? '' : 's'} selected
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={busy || selected.size === 0}
            onClick={() => {
              setBusy(true)
              void Promise.resolve(onConfirm([...selected])).finally(() => setBusy(false))
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
