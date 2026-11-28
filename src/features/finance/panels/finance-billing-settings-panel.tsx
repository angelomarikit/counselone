import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Alert } from '@/components/ui/alert'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { FinanceSampleBanner } from '@/features/finance/components/finance-sample-banner'
import { useFirm } from '@/features/firms/firm-provider'
import {
  fetchBillingNotificationSettings,
  listNotificationDeliveries,
  saveBillingNotificationSettings,
} from '@/features/finance/billing-notifications-api'

export function FinanceBillingSettingsPanel({ suppressBanner = false }: { suppressBanner?: boolean }) {
  const { firmId, hasPermission } = useFirm()
  const queryClient = useQueryClient()
  const canEdit = hasPermission('billing.issue')

  const settingsQuery = useQuery({
    queryKey: ['billing-notification-settings', firmId],
    enabled: Boolean(firmId && hasPermission('billing.read')),
    queryFn: () => fetchBillingNotificationSettings(firmId!),
    retry: false,
  })

  const deliveriesQuery = useQuery({
    queryKey: ['billing-notification-deliveries', firmId],
    enabled: Boolean(firmId && hasPermission('billing.read')),
    queryFn: () => listNotificationDeliveries(firmId!),
    retry: false,
  })

  const [clientDays, setClientDays] = useState(3)
  const [trialDays, setTrialDays] = useState(3)
  const [autoClient, setAutoClient] = useState(true)

  useEffect(() => {
    if (settingsQuery.data) {
      setClientDays(settingsQuery.data.client_reminder_days_before)
      setTrialDays(settingsQuery.data.trial_reminder_days_before)
      setAutoClient(settingsQuery.data.auto_client_reminders_enabled)
    }
  }, [settingsQuery.data])

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!firmId) return
      await saveBillingNotificationSettings(firmId, {
        client_reminder_days_before: clientDays,
        trial_reminder_days_before: trialDays,
        auto_client_reminders_enabled: autoClient,
      })
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['billing-notification-settings', firmId] })
    },
  })

  const backendReady = !settingsQuery.isError

  return (
    <>
      {suppressBanner ? null : <FinanceSampleBanner />}
      {!backendReady ? (
        <Alert variant="info">
          Payment reminder automation needs the latest database migration (`20261128220000_billing_reminders_notifications`).
          Until then, use in-app trial banners and manual client follow-up.
        </Alert>
      ) : (
        <Alert variant="info">
          Client payment emails are queued automatically (default {clientDays} days before due date). Messages stay in the
          outbox until Resend or SMTP is connected — in-app alerts work immediately.
        </Alert>
      )}

      {firmId ? (
        <p className="text-sm">
          <Link to={`/app/${firmId}/finance/email-templates`} className="font-medium text-slate-teal hover:underline">
            Email templates →
          </Link>{' '}
          Edit client-facing payment and invoice messages (accordion editor).
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Payment reminders</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={autoClient}
                disabled={!canEdit || !backendReady}
                onChange={(e) => setAutoClient(e.target.checked)}
              />
              Send client invoice reminders automatically
            </label>
            <label className="block space-y-1">
              <Label>Days before client invoice due date</Label>
              <Input
                type="number"
                min={1}
                max={30}
                value={clientDays}
                disabled={!canEdit || !backendReady}
                onChange={(e) => setClientDays(Number(e.target.value) || 3)}
              />
            </label>
            <label className="block space-y-1">
              <Label>Days before trial end (email to firm billing contact)</Label>
              <Input
                type="number"
                min={1}
                max={14}
                value={trialDays}
                disabled={!canEdit || !backendReady}
                onChange={(e) => setTrialDays(Number(e.target.value) || 3)}
              />
            </label>
            <Button
              type="button"
              variant="primary"
              disabled={!canEdit || !backendReady || saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              Save reminder settings
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent notification deliveries</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {deliveriesQuery.isLoading ? <p className="text-muted">Loading…</p> : null}
            {deliveriesQuery.isError ? (
              <p className="text-muted">No delivery log yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {(deliveriesQuery.data ?? []).map((row) => (
                  <li key={row.id} className="py-2">
                    <p className="font-medium text-midnight-navy">{row.subject}</p>
                    <p className="text-xs text-muted">
                      {row.channel} · {row.status}
                      {row.recipient_email ? ` · ${row.recipient_email}` : ''} · {row.created_at.slice(0, 10)}
                    </p>
                  </li>
                ))}
                {!deliveriesQuery.data?.length ? (
                  <li className="py-2 text-muted">Reminders appear after the daily scheduler runs.</li>
                ) : null}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  )
}