import { supabase } from '@/lib/supabase'

export type BillingComposeEmailKind = 'billing_statement' | 'client_paid'

export async function previewBillingStatementEmail(firmId: string, invoiceId: string) {
  const { data, error } = await supabase.rpc('preview_client_billing_statement_email', {
    p_firm_id: firmId,
    p_invoice_id: invoiceId,
  })
  if (error) throw error
  return data as { subject?: string; body_text?: string; billing_statement_number?: string }
}

export async function previewClientInvoiceEmail(firmId: string, invoiceId: string) {
  const { data, error } = await supabase.rpc('preview_client_invoice_email', {
    p_firm_id: firmId,
    p_invoice_id: invoiceId,
  })
  if (error) throw error
  return data as { subject?: string; body_text?: string; invoice_number?: string | null }
}

async function sendComposeEmailWithPdf(
  firmId: string,
  invoiceId: string,
  deliveryKind: 'client_billing_statement_issued' | 'client_invoice_issued',
  options: {
    recipientContactIds: string[]
    subject: string
    bodyText: string
    pdfFilename: string
    pdfBase64: string
  },
) {
  const { data, error } = await supabase.functions.invoke('send-billing-statement-email', {
    body: {
      firm_id: firmId,
      invoice_id: invoiceId,
      recipient_ids: options.recipientContactIds,
      subject: options.subject,
      body_text: options.bodyText,
      pdf_filename: options.pdfFilename,
      pdf_base64: options.pdfBase64,
      delivery_kind: deliveryKind,
    },
  })
  if (error) throw error
  const result = data as { ok?: boolean; sent?: number; error?: string; details?: string[] }
  if (result?.error) {
    const detail = result.details?.length ? `: ${result.details.join('; ')}` : ''
    throw new Error(`${result.error}${detail}`)
  }
  return { queued_email_count: result?.sent ?? 0, skipped_email: false }
}

export async function sendBillingStatementEmailWithPdf(
  firmId: string,
  invoiceId: string,
  options: {
    recipientContactIds: string[]
    subject: string
    bodyText: string
    pdfFilename: string
    pdfBase64: string
  },
) {
  return sendComposeEmailWithPdf(firmId, invoiceId, 'client_billing_statement_issued', options)
}

export async function sendClientInvoiceEmailWithPdf(
  firmId: string,
  invoiceId: string,
  options: {
    recipientContactIds: string[]
    subject: string
    bodyText: string
    pdfFilename: string
    pdfBase64: string
  },
) {
  return sendComposeEmailWithPdf(firmId, invoiceId, 'client_invoice_issued', options)
}