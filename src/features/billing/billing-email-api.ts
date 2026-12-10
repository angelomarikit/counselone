import { supabase } from '@/lib/supabase'

export async function previewBillingStatementEmail(firmId: string, invoiceId: string) {
  const { data, error } = await supabase.rpc('preview_client_billing_statement_email', {
    p_firm_id: firmId,
    p_invoice_id: invoiceId,
  })
  if (error) throw error
  return data as { subject?: string; body_text?: string; billing_statement_number?: string }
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
  const { data, error } = await supabase.rpc('firm_send_client_billing_statement_email', {
    p_firm_id: firmId,
    p_invoice_id: invoiceId,
    p_recipient_contact_ids: options.recipientContactIds,
    p_subject: options.subject,
    p_body_text: options.bodyText,
    p_pdf_filename: options.pdfFilename,
    p_pdf_base64: options.pdfBase64,
  })
  if (error) throw error
  return data as { queued_email_count?: number; skipped_email?: boolean }
}