import { useQuery } from '@tanstack/react-query'
import { getTrialBarPreviewDays } from '@/lib/registration-session'
import { supabase } from '@/lib/supabase'
import type { TrialBarDays } from '@/features/subscription/trial-announcement-bar'

export type WorkspaceBannersPayload = {
  trial?: {
    show?: boolean
    expired?: boolean
    days_remaining?: number
    trial_ends_at?: string
    hours_remaining?: number
  } | null
  saas_payment_due?: {
    show?: boolean
    invoice_number?: string
    due_date?: string
    amount_php?: number
    days_until_due?: number
  } | null
}

export function useFirmWorkspaceBanners(firmId: string | undefined, enabled: boolean) {
  const preview = getTrialBarPreviewDays()

  const query = useQuery({
    queryKey: ['firm-workspace-banners', firmId],
    enabled: Boolean(firmId && enabled),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_firm_workspace_banners', { p_firm_id: firmId! })
      if (!error && data) return data as WorkspaceBannersPayload

      const subRes = await supabase.rpc('get_firm_subscription', { p_firm_id: firmId! })
      if (subRes.error) throw subRes.error
      const sub = subRes.data as {
        is_trialing?: boolean
        trial_expired?: boolean
        trial_days_remaining?: number | null
        trial_ends_at?: string | null
        account_type?: string
        billing_status?: string
      }
      const trial =
        sub.account_type === 'partner'
          ? null
          : sub.is_trialing || sub.trial_expired
            ? {
                show: true,
                expired: Boolean(sub.trial_expired),
                days_remaining: sub.trial_days_remaining ?? 0,
                trial_ends_at: sub.trial_ends_at ?? undefined,
                hours_remaining: undefined,
              }
            : null
      return { trial, saas_payment_due: null }
    },
    staleTime: 60_000,
    refetchInterval: preview !== null ? false : 5 * 60_000,
  })

  if (preview !== null) {
    if (preview === 'paid') {
      return { query, trial: null, paymentDue: null }
    }
    const days = preview === -1 ? 0 : preview
    return {
      query,
      trial: {
        daysRemaining: Math.max(0, days) as TrialBarDays,
        expired: days <= 0,
        trialEndsAt: undefined as string | undefined,
        hoursRemaining: undefined as number | undefined,
        mode: 'preview' as const,
      },
      paymentDue: null,
    }
  }

  const trial = query.data?.trial
  const payment = query.data?.saas_payment_due

  const trialBanner =
    trial?.show
      ? {
          daysRemaining: Math.max(0, Math.min(99, trial.days_remaining ?? 0)) as TrialBarDays,
          expired: Boolean(trial.expired),
          trialEndsAt: trial.trial_ends_at,
          hoursRemaining: trial.hours_remaining,
          mode: 'live' as const,
        }
      : null

  const paymentDue =
    payment?.show && payment.invoice_number && payment.due_date
      ? {
          invoiceNumber: payment.invoice_number,
          dueDate: payment.due_date,
          amountPhp: Number(payment.amount_php ?? 0),
          daysUntilDue: Number(payment.days_until_due ?? 0),
        }
      : null

  return { query, trial: trialBanner, paymentDue }
}