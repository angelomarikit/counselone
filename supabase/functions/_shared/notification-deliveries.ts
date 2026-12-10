/** Flush pending notification_deliveries rows via Resend (service role). */

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'

type DeliveryRow = {
  id: string
  recipient_email: string | null
  subject: string
  body_text: string
  kind: string
  payload: Record<string, unknown> | null
}

function resendAttachments(payload: Record<string, unknown> | null): { filename: string; content: string }[] {
  const raw = payload?.attachments
  if (!Array.isArray(raw)) return []
  const out: { filename: string; content: string }[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const filename = typeof row.filename === 'string' ? row.filename.trim() : ''
    const content = typeof row.content === 'string' ? row.content.trim() : ''
    if (filename && content) out.push({ filename, content })
  }
  return out
}

import { sendViaResend } from './resend-send.ts'

export type DeliverSummary = {
  attempted: number
  sent: number
  failed: number
  skipped: number
  errors: { id: string; message: string }[]
}

export async function flushPendingNotificationDeliveries(
  supabase: SupabaseClient,
  options: { resendKey: string; emailFrom: string; limit?: number; firmId?: string },
): Promise<DeliverSummary> {
  const summary: DeliverSummary = { attempted: 0, sent: 0, failed: 0, skipped: 0, errors: [] }
  const limit = Math.min(Math.max(options.limit ?? 25, 1), 100)

  let query = supabase
    .from('notification_deliveries')
    .select('id, recipient_email, subject, body_text, kind, payload')
    .eq('status', 'pending')
    .eq('channel', 'email')
    .lte('scheduled_for', new Date().toISOString())
    .order('created_at', { ascending: true })
    .limit(limit)

  if (options.firmId) query = query.eq('firm_id', options.firmId)

  const { data: rows, error } = await query

  if (error) {
    summary.errors.push({ id: 'query', message: error.message })
    return summary
  }

  for (const row of (rows ?? []) as DeliveryRow[]) {
    summary.attempted += 1
    const to = row.recipient_email?.trim() ?? ''
    if (!to) {
      await supabase
        .from('notification_deliveries')
        .update({ status: 'failed', error_message: 'missing_recipient', processed_at: new Date().toISOString() })
        .eq('id', row.id)
        .eq('status', 'pending')
      summary.failed += 1
      continue
    }

    try {
      const attachments = resendAttachments(row.payload)
      const { id: providerId } = await sendViaResend({
        resendKey: options.resendKey,
        emailFrom: options.emailFrom,
        to,
        subject: row.subject,
        text: row.body_text,
        tags: [{ name: 'kind', value: row.kind }],
        attachments,
      })

      await supabase
        .from('notification_deliveries')
        .update({
          status: 'sent',
          processed_at: new Date().toISOString(),
          error_message: null,
          payload: { ...(row.payload ?? {}), ...(providerId ? { resend_id: providerId } : {}) },
        })
        .eq('id', row.id)
        .eq('status', 'pending')

      summary.sent += 1
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      await supabase
        .from('notification_deliveries')
        .update({ status: 'failed', error_message: msg.slice(0, 500), processed_at: new Date().toISOString() })
        .eq('id', row.id)
        .eq('status', 'pending')
      summary.failed += 1
      summary.errors.push({ id: row.id, message: msg })
    }
  }

  return summary
}