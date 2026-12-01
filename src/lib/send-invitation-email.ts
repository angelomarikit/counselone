import { supabase } from '@/lib/supabase'

export async function sendInvitationEmail(params: {
  to: string
  token: string
  firmName?: string
}): Promise<{ ok: boolean; skipped?: boolean; detail?: string }> {
  const { data, error } = await supabase.functions.invoke('send-invitation-email', {
    body: {
      to: params.to.trim(),
      token: params.token,
      firmName: params.firmName,
    },
  })

  if (error) {
    return { ok: false, detail: error.message }
  }

  if (data && typeof data === 'object' && 'error' in data) {
    const msg = String((data as { error: unknown }).error)
    if (msg.includes('not configured')) return { ok: false, skipped: true, detail: msg }
    return { ok: false, detail: msg }
  }

  return { ok: true }
}