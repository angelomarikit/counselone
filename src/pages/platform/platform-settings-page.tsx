import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AppLoader } from '@/components/layout/app-loader'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SaveSuccessModal } from '@/components/ui/save-success-modal'
import { supabase } from '@/lib/supabase'
import { showQueryError } from '@/lib/query-ui'
import { formatUserError } from '@/lib/user-messages'

type Settings = {
  billing_entity_name: string
  support_email: string
  default_due_days: number
  invoice_footer_notes: string
  xendit_checkout_enabled: boolean
}

export function PlatformSettingsPage() {
  const queryClient = useQueryClient()
  const [form, setForm] = useState<Settings>({
    billing_entity_name: 'CounselOne',
    support_email: '',
    default_due_days: 14,
    invoice_footer_notes: '',
    xendit_checkout_enabled: false,
  })
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [saving, setSaving] = useState(false)

  const settingsQuery = useQuery({
    queryKey: ['platform-operator-settings'],
    queryFn: async () => {
      const { data, error: qErr } = await supabase.rpc('platform_get_operator_settings')
      if (qErr) throw qErr
      return data as Settings
    },
  })

  useEffect(() => {
    if (settingsQuery.data) {
      setForm({
        billing_entity_name: settingsQuery.data.billing_entity_name ?? 'CounselOne',
        support_email: settingsQuery.data.support_email ?? '',
        default_due_days: Number(settingsQuery.data.default_due_days ?? 14),
        invoice_footer_notes: settingsQuery.data.invoice_footer_notes ?? '',
        xendit_checkout_enabled: Boolean(settingsQuery.data.xendit_checkout_enabled),
      })
    }
  }, [settingsQuery.data])

  const onSave = async () => {
    setSaving(true)
    setError(null)
    const { error: uErr } = await supabase.rpc('platform_upsert_operator_settings', {
      p_billing_entity_name: form.billing_entity_name.trim(),
      p_support_email: form.support_email.trim() || undefined,
      p_default_due_days: form.default_due_days,
      p_invoice_footer_notes: form.invoice_footer_notes.trim() || undefined,
      p_xendit_checkout_enabled: form.xendit_checkout_enabled,
    })
    setSaving(false)
    if (uErr) {
      setError(formatUserError(uErr, 'Could not save settings.'))
      return
    }
    setSuccess(true)
    await queryClient.invalidateQueries({ queryKey: ['platform-operator-settings'] })
    await queryClient.invalidateQueries({ queryKey: ['platform-subscription-checkout-options'] })
  }

  if (settingsQuery.isLoading) {
    return <AppLoader variant="content" label="Loading settings…" />
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <SaveSuccessModal
        open={success}
        title="Settings saved"
        message="Platform billing preferences were updated."
        onClose={() => setSuccess(false)}
      />

      <div>
        <h1 className="text-2xl font-semibold text-midnight-navy">Settings</h1>
        <p className="text-sm text-muted">Billing identity and defaults for platform invoices.</p>
      </div>

      {error ? <Alert variant="error">{error}</Alert> : null}
      {showQueryError(settingsQuery) ? (
        <Alert variant="error">{formatUserError(settingsQuery.error)}</Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Billing & invoices</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field label="Legal / billing entity name">
            <Input
              className="h-11"
              value={form.billing_entity_name}
              onChange={(e) => setForm((s) => ({ ...s, billing_entity_name: e.target.value }))}
            />
          </Field>
          <Field label="Support email (shown on invoices)">
            <Input
              type="email"
              className="h-11"
              value={form.support_email}
              onChange={(e) => setForm((s) => ({ ...s, support_email: e.target.value }))}
            />
          </Field>
          <Field label="Default payment due (days)">
            <Input
              type="number"
              min={1}
              max={90}
              className="h-11"
              value={form.default_due_days}
              onChange={(e) => setForm((s) => ({ ...s, default_due_days: Number(e.target.value) }))}
            />
          </Field>
          <Field label="Invoice footer notes">
            <textarea
              className="min-h-[88px] w-full rounded-md border border-border px-3 py-2 text-sm"
              value={form.invoice_footer_notes}
              onChange={(e) => setForm((s) => ({ ...s, invoice_footer_notes: e.target.value }))}
            />
          </Field>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-warm-ivory/40 p-4">
            <input
              type="checkbox"
              className="mt-1"
              checked={form.xendit_checkout_enabled}
              onChange={(e) => setForm((s) => ({ ...s, xendit_checkout_enabled: e.target.checked }))}
            />
            <span className="text-sm">
              <span className="font-medium text-midnight-navy">Enable Xendit checkout for firms</span>
              <span className="mt-1 block text-muted">
                When off, firms only see manual transfer payments; the Xendit card setup block is hidden. Turn on when
                Xendit is live in production.
              </span>
            </span>
          </label>
          <Button type="button" className="h-11" loading={saving} onClick={() => void onSave()}>
            Save settings
          </Button>
        </CardContent>
      </Card>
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