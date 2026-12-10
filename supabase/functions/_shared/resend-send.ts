export function textToHtml(text: string): string {
  const escaped = text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
  return `<div style="font-family:system-ui,sans-serif;line-height:1.5;white-space:pre-wrap">${escaped}</div>`
}

export type ResendAttachment = { filename: string; content: string }

export async function sendViaResend(options: {
  resendKey: string
  emailFrom: string
  to: string
  subject: string
  text: string
  tags?: { name: string; value: string }[]
  attachments?: ResendAttachment[]
}): Promise<{ id: string | null; raw: string }> {
  const attachments = (options.attachments ?? []).filter((a) => a.filename && a.content)
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${options.resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: options.emailFrom,
      to: [options.to],
      subject: options.subject,
      text: options.text,
      html: textToHtml(options.text),
      ...(options.tags?.length ? { tags: options.tags } : {}),
      ...(attachments.length ? { attachments } : {}),
    }),
  })

  const raw = await response.text()
  if (!response.ok) {
    throw new Error(raw.slice(0, 500) || `resend_http_${response.status}`)
  }

  let id: string | null = null
  try {
    const parsed = JSON.parse(raw) as { id?: string }
    id = parsed.id ?? null
  } catch {
    /* ignore */
  }
  return { id, raw }
}