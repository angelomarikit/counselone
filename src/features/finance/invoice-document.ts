import { z } from 'zod'
import { supabase } from '@/lib/supabase'
import {
  buildClientDocumentHtml,
  printClientDocumentHtml,
  rememberClientDocumentHtmlBlob,
} from '@/lib/client-document-pdf'

const money = z.coerce.number()
const optionalText = z.union([z.string(), z.null(), z.undefined()]).transform((v) => v ?? '')

const docSchema = z.object({
  invoice: z.object({
    id: z.string(),
    status: z.string(),
    invoice_number: z.string().nullable(),
    billing_statement_number: z.string().nullable().optional(),
    billing_statement_issued_at: z.string().nullable().optional(),
    statement_paid_at: z.string().nullable().optional(),
    currency: z.string(),
    subtotal: money,
    tax_amount: money,
    total: money,
    amount_paid: money,
    issue_date: z.string().nullable(),
    due_date: z.string().nullable(),
    notes: z.string().nullable(),
    billing_fx_quote_currency: z.string().nullable().optional(),
    billing_fx_rate: z.union([money, z.null()]).optional(),
    billing_fx_locked_on: z.string().nullable().optional(),
  }),
  lines: z.array(
    z.object({
      id: z.string(),
      description: z.string(),
      quantity_hours: money,
      unit_price: money,
      line_total: money,
      time_entry_id: z.union([z.string(), z.null()]).optional(),
      expense_id: z.union([z.string(), z.null()]).optional(),
    }),
  ),
  client: z
    .object({
      id: z.string(),
      display_name: z.string(),
      email: z.string().nullable().optional(),
      address: optionalText,
    })
    .nullable()
    .optional(),
  matter: z
    .object({
      id: z.string(),
      reference_number: z.string(),
      title: z.string(),
    })
    .nullable()
    .optional(),
  firm: z.object({
    id: z.string(),
    name: z.string(),
    legal_name: z.string().nullable(),
    registration_number: z.string().nullable(),
    logo_url: z.string().nullable(),
    default_currency: z.string(),
  }),
  bir: z.object({
    tin: optionalText,
    registered_name: optionalText,
    registered_address: optionalText,
    vat_status: z.union([z.string(), z.null(), z.undefined()]).transform((v) => v || 'non_vat'),
  }),
})

export type FirmInvoiceDocument = z.infer<typeof docSchema>

export async function fetchFirmInvoiceDocument(firmId: string, invoiceId: string): Promise<FirmInvoiceDocument> {
  const { data, error } = await supabase.rpc('get_firm_invoice_document', {
    p_firm_id: firmId,
    p_invoice_id: invoiceId,
  })
  if (error) throw error
  const parsed = docSchema.safeParse(data)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const path = issue?.path?.length ? issue.path.join('.') : 'document'
    throw new Error(`invoice_document_invalid:${path}`)
  }
  return parsed.data
}

export function downloadBillingStatementPdf(doc: FirmInvoiceDocument) {
  if (!doc.lines.length) {
    throw new Error('billing_document_no_lines')
  }
  const bs = doc.invoice.billing_statement_number?.trim()
  if (!bs) {
    throw new Error('billing_statement_not_issued')
  }
  const html = buildClientDocumentHtml(doc, 'billing_statement')
  rememberClientDocumentHtmlBlob(doc, 'billing_statement')
  printClientDocumentHtml(html, `Billing statement ${bs}`)
}

export function downloadInvoicePdf(doc: FirmInvoiceDocument) {
  if (!doc.lines.length) {
    throw new Error('billing_document_no_lines')
  }
  const html = buildClientDocumentHtml(doc, 'invoice')
  rememberClientDocumentHtmlBlob(doc, 'invoice')
  printClientDocumentHtml(html)
}