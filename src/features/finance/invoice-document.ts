import { z } from 'zod'
import { supabase } from '@/lib/supabase'
import { downloadFinancePdf } from '@/lib/finance-report-export'
import { formatMoney } from '@/lib/money'

const money = z.coerce.number()
const optionalText = z.union([z.string(), z.null(), z.undefined()]).transform((v) => v ?? '')

const docSchema = z.object({
  invoice: z.object({
    id: z.string(),
    status: z.string(),
    invoice_number: z.string().nullable(),
    currency: z.string(),
    subtotal: money,
    tax_amount: money,
    total: money,
    amount_paid: money,
    issue_date: z.string().nullable(),
    due_date: z.string().nullable(),
    notes: z.string().nullable(),
  }),
  lines: z.array(
    z.object({
      id: z.string(),
      description: z.string(),
      quantity_hours: money,
      unit_price: money,
      line_total: money,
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

export function downloadInvoicePdf(doc: FirmInvoiceDocument) {
  const cur = doc.invoice.currency
  const issuer = doc.bir.registered_name || doc.firm.legal_name || doc.firm.name
  const tin = doc.bir.tin || doc.firm.registration_number || '—'
  const client = doc.client?.display_name ?? 'Client'
  const matter = doc.matter ? `${doc.matter.reference_number} — ${doc.matter.title}` : '—'

  downloadFinancePdf(
    `Invoice ${doc.invoice.invoice_number ?? 'DRAFT'}`,
    `${issuer} · TIN ${tin}`,
    [
      {
        title: 'Invoice details',
        headers: ['Field', 'Value'],
        rows: [
          ['Invoice number', doc.invoice.invoice_number ?? 'DRAFT'],
          ['Issue date', doc.invoice.issue_date ?? '—'],
          ['Due date', doc.invoice.due_date ?? '—'],
          ['Bill to', client],
          ['Matter', matter],
          ['VAT status', doc.bir.vat_status],
        ],
      },
      {
        title: 'Line items',
        headers: ['Description', 'Qty/Hrs', 'Unit', 'Line total'],
        rows: doc.lines.map((l) => [
          l.description,
          String(l.quantity_hours),
          formatMoney(l.unit_price, cur),
          formatMoney(l.line_total, cur),
        ]),
      },
      {
        title: 'Totals',
        headers: ['', 'Amount'],
        rows: [
          ['Subtotal', formatMoney(doc.invoice.subtotal, cur)],
          ['Tax', formatMoney(doc.invoice.tax_amount, cur)],
          ['Total', formatMoney(doc.invoice.total, cur)],
          ['Paid', formatMoney(doc.invoice.amount_paid, cur)],
          ['Balance due', formatMoney(Math.max(doc.invoice.total - doc.invoice.amount_paid, 0), cur)],
        ],
      },
    ],
  )
}