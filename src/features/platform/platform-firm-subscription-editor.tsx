import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { supabase } from '@/lib/supabase'
import type { FirmAccountType, FirmBillingStatus } from '@/types/database'
import type { PlatformFirmDetail } from '@/features/platform/platform-firm-types'

const schema = z.object({
  account_type: z.enum(['partner', 'standard', 'trial', 'suspended_billing']),
  seat_limit: z.number().int().min(1).max(500),
  monthly_amount_php: z.number().min(0),
  billing_status: z.enum(['none', 'payment_pending', 'active', 'past_due']),
  xendit_customer_id: z.string().optional(),
  operator_notes: z.string().max(2000).optional(),
})

type FormValues = z.infer<typeof schema>

export function PlatformFirmSubscriptionEditor({
  firmId,
  detail,
}: {
  firmId: string
  detail: PlatformFirmDetail
}) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      account_type: detail.subscription.account_type,
      seat_limit: detail.subscription.seat_limit,
      monthly_amount_php: Number(detail.subscription.monthly_amount_php),
      billing_status: detail.subscription.billing_status,
      xendit_customer_id: detail.subscription.xendit_customer_id ?? '',
      operator_notes: detail.subscription.operator_notes ?? '',
    },
  })

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null)
    setSaved(false)
    const { error: rpcError } = await supabase.rpc('platform_upsert_firm_subscription', {
      p_firm_id: firmId,
      p_account_type: values.account_type as FirmAccountType,
      p_seat_limit: values.seat_limit,
      p_monthly_amount_php: values.monthly_amount_php,
      p_billing_status: values.billing_status as FirmBillingStatus,
      p_xendit_customer_id: values.xendit_customer_id?.trim() || undefined,
      p_operator_notes: values.operator_notes?.trim() || undefined,
    })
    if (rpcError) {
      setError(rpcError.message)
      return
    }
    setSaved(true)
    await queryClient.invalidateQueries({ queryKey: ['platform-firm', firmId] })
    await queryClient.invalidateQueries({ queryKey: ['platform-firms'] })
  })

  return (
    <form className="max-w-xl space-y-5" onSubmit={onSubmit}>
      {error ? <Alert variant="error">{error}</Alert> : null}
      {saved ? <Alert variant="success">Subscription profile saved.</Alert> : null}

      <Field>
        <Label htmlFor="account_type">Account type</Label>
        <Select id="account_type" className="h-11 w-full" {...form.register('account_type')}>
          <option value="partner">Partner</option>
          <option value="standard">Standard</option>
          <option value="trial">Trial</option>
          <option value="suspended_billing">Suspended billing</option>
        </Select>
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <Label htmlFor="seat_limit">Seat limit</Label>
          <Input
            id="seat_limit"
            type="number"
            min={1}
            max={500}
            className="h-11"
            {...form.register('seat_limit', { valueAsNumber: true })}
          />
        </Field>
        <Field>
          <Label htmlFor="monthly_amount_php">Monthly amount (PHP)</Label>
          <Input
            id="monthly_amount_php"
            type="number"
            step="0.01"
            className="h-11"
            {...form.register('monthly_amount_php', { valueAsNumber: true })}
          />
        </Field>
      </div>

      <Field>
        <Label htmlFor="billing_status">Billing status</Label>
        <Select id="billing_status" className="h-11 w-full" {...form.register('billing_status')}>
          <option value="none">None</option>
          <option value="payment_pending">Payment pending</option>
          <option value="active">Active</option>
          <option value="past_due">Past due</option>
        </Select>
      </Field>

      <Field>
        <Label htmlFor="xendit_customer_id">Xendit customer ID</Label>
        <Input
          id="xendit_customer_id"
          className="h-11 font-mono text-sm"
          placeholder="Optional — future integration"
          {...form.register('xendit_customer_id')}
        />
      </Field>

      <Field>
        <Label htmlFor="operator_notes">Internal notes</Label>
        <textarea
          id="operator_notes"
          rows={4}
          className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
          {...form.register('operator_notes')}
        />
      </Field>

      <p className="text-xs text-muted">
        Active members: {detail.counts.active_members} (invited: {detail.counts.invited_members})
      </p>

      <Button type="submit" className="h-11" loading={form.formState.isSubmitting}>
        Save subscription
      </Button>
    </form>
  )
}

function Field({ children }: { children: React.ReactNode }) {
  return <div className="space-y-1.5">{children}</div>
}