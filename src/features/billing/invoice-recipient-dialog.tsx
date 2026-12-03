import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabase'

export type InvoiceRecipient = {
  contact_id: string
  display_name: string
  email: string
  is_primary: boolean
  party_role: string | null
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
  onConfirm: (contactIds: string[]) => void | Promise<void>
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
      setSelected(new Set(list.filter((r) => r.email).map((r) => r.contact_id)))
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
        <p className="mt-1 text-sm text-muted">Choose who receives this invoice by email.</p>
        {loadErr ? <p className="mt-3 text-sm text-destructive">{loadErr}</p> : null}
        <ul className="mt-4 max-h-64 space-y-2 overflow-y-auto">
          {rows.length === 0 ? (
            <li className="text-sm text-muted">No contacts with email on this matter.</li>
          ) : (
            rows.map((r) => (
              <li key={r.contact_id}>
                <label className="flex cursor-pointer items-start gap-2 rounded-md border border-border/70 px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 accent-midnight-navy"
                    checked={selected.has(r.contact_id)}
                    onChange={() => toggle(r.contact_id)}
                  />
                  <span>
                    <span className="font-medium text-midnight-navy">{r.display_name}</span>
                    <span className="block text-xs text-muted">{r.email}</span>
                    {r.is_primary ? (
                      <span className="text-xs text-slate-teal">Primary client</span>
                    ) : r.party_role ? (
                      <span className="text-xs text-muted capitalize">{r.party_role.replaceAll('_', ' ')}</span>
                    ) : null}
                  </span>
                </label>
              </li>
            ))
          )}
        </ul>
        <div className="mt-5 flex justify-end gap-2">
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