import type { FirmInvoiceDocument } from '@/features/finance/invoice-document'
import { normalizeCurrencyCode } from '@/lib/currencies'
import { invoiceLineTableCells, isBillableTimeInvoiceLine } from '@/lib/invoice-line-display'
import { formatMoney } from '@/lib/money'
import { formatMatterLabel } from '@/lib/matter-label'
import { supabase } from '@/lib/supabase'

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function issuerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0]![0]! + parts[1]![0]!).toUpperCase()
  return name.slice(0, 2).toUpperCase() || 'CO'
}

export function buildClientDocumentHtml(doc: FirmInvoiceDocument, kind: 'billing_statement' | 'invoice'): string {
  const cur = doc.invoice.currency
  const issuerName = doc.bir.registered_name || doc.firm.legal_name || doc.firm.name
  const displayName =
    doc.firm.name && doc.firm.legal_name && doc.firm.name !== doc.firm.legal_name ? doc.firm.name : null
  const logoUrl = doc.firm.logo_url?.trim() || null
  const tin = doc.bir.tin || doc.firm.registration_number?.trim() || null
  const bsNo = doc.invoice.billing_statement_number?.trim() || null
  const invNo = doc.invoice.invoice_number?.trim() || null

  const docKindLabel = kind === 'billing_statement' ? 'Billing' : 'Invoice'
  const docNumber = kind === 'billing_statement' ? bsNo ?? '—' : invNo ?? '—'
  const issueDate =
    kind === 'billing_statement'
      ? (doc.invoice.billing_statement_issued_at ?? doc.invoice.issue_date ?? '—')
      : (doc.invoice.issue_date ?? '—')
  const dateLabel = kind === 'billing_statement' ? 'Billing date' : 'Invoice date'

  const clientName = doc.client?.display_name ?? '—'
  const clientAddr = doc.client?.address?.trim() || '—'
  const matterLabel = doc.matter
    ? formatMatterLabel({
        reference_number: doc.matter.reference_number,
        title: doc.matter.title,
        clientCompanyName: doc.client?.display_name ?? '',
      })
    : '—'

  const subtotal = Number(doc.invoice.subtotal)
  const taxAmount = Number(doc.invoice.tax_amount)
  const total = Number(doc.invoice.total)
  const amountPaid = Number(doc.invoice.amount_paid)
  const balance = Math.max(total - amountPaid, 0)

  const hasTimeLines = doc.lines.some((l) =>
    isBillableTimeInvoiceLine({
      quantity_hours: Number(l.quantity_hours),
      unit_price: Number(l.unit_price),
      line_total: Number(l.line_total),
      time_entry_id: l.time_entry_id,
      expense_id: l.expense_id,
    }),
  )
  const quantityHeader = hasTimeLines ? 'Minutes' : 'Qty'
  const unitHeader = hasTimeLines ? 'Rate / hr' : 'Unit'

  const lineRows = doc.lines
    .map((l) => {
      const cells = invoiceLineTableCells({
        quantity_hours: Number(l.quantity_hours),
        unit_price: Number(l.unit_price),
        line_total: Number(l.line_total),
        time_entry_id: l.time_entry_id,
        expense_id: l.expense_id,
      })
      return `<tr>
        <td class="desc">${escapeHtml(l.description)}</td>
        <td class="num">${escapeHtml(cells.quantityDisplay)}</td>
        <td class="num">${escapeHtml(formatMoney(Number(l.unit_price), cur))}</td>
        <td class="num">${escapeHtml(formatMoney(cells.amount, cur))}</td>
      </tr>`
    })
    .join('')

  const logoBlock = logoUrl
    ? `<img src="${escapeHtml(logoUrl)}" alt="" class="logo-img" />`
    : `<div class="logo-fallback" aria-hidden="true">${escapeHtml(issuerInitials(issuerName))}</div>`

  const tinLine = tin
    ? `<p class="tin">TIN: ${escapeHtml(tin)}</p>`
    : `<p class="tin muted-sm">Add tax ID in Firm Settings.</p>`

  const totalLabel = kind === 'billing_statement' ? 'Amount due' : 'Total'
  const taxDisplay = taxAmount > 0 ? formatMoney(taxAmount, cur) : '—'

  const fxQuote = doc.invoice.billing_fx_quote_currency?.trim() || null
  const fxRate = doc.invoice.billing_fx_rate != null ? Number(doc.invoice.billing_fx_rate) : null
  const fxLockedOn = doc.invoice.billing_fx_locked_on?.trim() || null
  const fxEquivalentRow =
    kind === 'billing_statement' && fxQuote && fxRate != null && fxRate > 0 && normalizeCurrencyCode(cur) !== normalizeCurrencyCode(fxQuote)
      ? `<tr class="muted">
        <td>Equivalent (${escapeHtml(fxQuote)})</td>
        <td class="num">${escapeHtml(formatMoney(total * fxRate, fxQuote))}</td>
      </tr>
      <tr class="muted"><td colspan="2" style="font-size:10px;padding-top:2px">
        Exchange rate locked ${escapeHtml(fxLockedOn ?? '')} (1 ${escapeHtml(cur)} = ${escapeHtml(String(fxRate))} ${escapeHtml(fxQuote)}) — reference for client payment
      </td></tr>`
      : ''

  const paidRows =
    kind === 'invoice' && amountPaid > 0
      ? `<tr class="muted"><td>Paid</td><td class="num">${escapeHtml(formatMoney(amountPaid, cur))}</td></tr>`
      : ''

  const balanceRow =
    kind === 'invoice' && balance > 0 && amountPaid > 0
      ? `<tr><td>Balance due</td><td class="num">${escapeHtml(formatMoney(balance, cur))}</td></tr>`
      : ''

  const notesBlock = doc.invoice.notes?.trim()
    ? `<section class="notes"><p class="label">Notes</p><p>${escapeHtml(doc.invoice.notes.trim())}</p></section>`
    : ''

  const generated = new Date().toLocaleString('en-PH')

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"/><title>${escapeHtml(docKindLabel)} ${escapeHtml(docNumber)}</title>
<style>
  html, body { margin: 0; padding: 0; background: #fff; }
  body {
    font-family: system-ui, -apple-system, "Segoe UI", Arial, sans-serif;
    font-size: 13px;
    line-height: 1.45;
    color: #172B3A;
  }
  .page {
    max-width: 210mm;
    margin: 0 auto;
    padding: 40px 48px 32px;
  }
  table { border-collapse: collapse; }
  .header-table {
    width: 100%;
    border-bottom: 1px solid #e2e0db;
    margin-bottom: 24px;
    padding-bottom: 24px;
  }
  .header-table td { vertical-align: top; }
  .header-right { text-align: right; width: 40%; }
  .brand-table td { vertical-align: top; padding-right: 16px; }
  .logo-img, .logo-fallback {
    width: 64px; height: 64px;
    border-radius: 8px; border: 1px solid #e2e0db;
    object-fit: contain; background: #fff;
  }
  .logo-fallback {
    text-align: center; line-height: 64px;
    font-size: 12px; font-weight: 600; color: #6b7280;
    background: #f9f8f6; border-style: dashed;
  }
  .issuer-name {
    font-family: Georgia, "Times New Roman", serif;
    font-size: 20px; font-weight: 600; margin: 0;
  }
  .trade-name { font-size: 13px; color: #6b7280; margin: 4px 0 0; }
  .tin { margin: 8px 0 0; font-size: 13px; color: #6b7280; }
  .muted-sm { font-size: 12px; }
  .kind {
    font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #6b7280; margin: 0;
  }
  .number {
    font-family: Georgia, "Times New Roman", serif;
    font-size: 18px; font-weight: 600; margin: 4px 0 0;
  }
  .dates { margin: 12px 0 0; font-size: 13px; color: #6b7280; }
  .dates p { margin: 2px 0; }
  .parties-table { width: 100%; margin-top: 24px; }
  .parties-table td { vertical-align: top; width: 50%; padding-right: 12px; }
  .label {
    font-size: 11px; font-weight: 600; text-transform: uppercase;
    letter-spacing: 0.04em; color: #6b7280; margin: 0 0 4px;
  }
  .party-name { font-weight: 500; margin: 0; }
  .party-detail { margin: 2px 0 0; color: #6b7280; }
  table.lines {
    width: 100%; margin-top: 32px;
  }
  table.lines thead tr { border-bottom: 1px solid #e2e0db; }
  table.lines th {
    text-align: left; font-size: 11px; font-weight: 600;
    text-transform: uppercase; letter-spacing: 0.04em; color: #6b7280;
    padding: 8px 8px 8px 0;
  }
  table.lines th.num, table.lines td.num { text-align: right; padding-right: 0; padding-left: 8px; }
  table.lines tbody tr { border-bottom: 1px solid #e2e0db; }
  table.lines td { padding: 12px 8px 12px 0; vertical-align: top; }
  table.lines td.desc { padding-right: 12px; }
  .totals-outer { width: 100%; margin-top: 24px; }
  table.totals {
    width: 256px; margin-left: auto;
    font-size: 13px;
  }
  table.totals td { padding: 4px 0; }
  table.totals td.num { text-align: right; }
  table.totals tr.muted td { color: #6b7280; }
  table.totals tr.grand td {
    border-top: 1px solid #e2e0db; padding-top: 8px; font-weight: 600;
  }
  .notes { margin-top: 24px; }
  .footer {
    margin-top: 32px; padding-top: 16px; border-top: 1px solid #f0eeea;
    font-size: 10px; color: #9ca3af;
  }
  @media print {
    @page { size: A4; margin: 12mm; }
    .page { padding: 0; max-width: none; }
  }
</style></head><body>
  <div class="page">
    <table class="header-table" cellpadding="0" cellspacing="0">
      <tr>
        <td>
          <table class="brand-table" cellpadding="0" cellspacing="0">
            <tr>
              <td style="width:64px;vertical-align:top">${logoBlock}</td>
              <td>
                <p class="issuer-name">${escapeHtml(issuerName)}</p>
                ${displayName ? `<p class="trade-name">${escapeHtml(displayName)}</p>` : ''}
                ${tinLine}
              </td>
            </tr>
          </table>
        </td>
        <td class="header-right">
          <p class="kind">${escapeHtml(docKindLabel)}</p>
          <p class="number">${escapeHtml(docNumber)}</p>
          <div class="dates">
            <p>${escapeHtml(dateLabel)}: ${escapeHtml(issueDate)}</p>
            <p>Due date: ${escapeHtml(doc.invoice.due_date ?? '—')}</p>
          </div>
        </td>
      </tr>
    </table>

    <table class="parties-table" cellpadding="0" cellspacing="0">
      <tr>
        <td>
          <p class="label">Bill to</p>
          <p class="party-name">${escapeHtml(clientName)}</p>
          <p class="party-detail">${escapeHtml(clientAddr)}</p>
        </td>
        <td>
          <p class="label">Matter</p>
          <p class="party-name">${escapeHtml(matterLabel)}</p>
        </td>
      </tr>
    </table>

    <table class="lines">
      <thead>
        <tr>
          <th>Description</th>
          <th class="num">${escapeHtml(quantityHeader)}</th>
          <th class="num">${escapeHtml(unitHeader)}</th>
          <th class="num">Amount</th>
        </tr>
      </thead>
      <tbody>${lineRows}</tbody>
    </table>

    <table class="totals-outer" cellpadding="0" cellspacing="0">
      <tr>
        <td align="right">
          <table class="totals" cellpadding="0" cellspacing="0">
            <tr class="muted">
              <td>Subtotal</td>
              <td class="num">${escapeHtml(formatMoney(subtotal, cur))}</td>
            </tr>
            <tr class="muted">
              <td>Tax</td>
              <td class="num">${escapeHtml(taxDisplay)}</td>
            </tr>
            <tr class="grand">
              <td>${escapeHtml(totalLabel)}</td>
              <td class="num">${escapeHtml(formatMoney(total, cur))}</td>
            </tr>
            ${fxEquivalentRow}
            ${paidRows}
            ${balanceRow}
          </table>
        </td>
      </tr>
    </table>

    ${notesBlock}

    <p class="footer">Generated ${escapeHtml(generated)} · Verify amounts before sharing with the client.</p>
  </div>
</body></html>`
}

const documentHtmlBlobCache = new Map<string, Blob>()

function documentCacheKey(invoiceId: string, kind: 'billing_statement' | 'invoice'): string {
  return `${invoiceId}:${kind}`
}

/** Same bytes as the Billing PDF / Receipt PDF blob URL (`blob:…`). */
export function createClientDocumentHtmlBlob(
  doc: FirmInvoiceDocument,
  kind: 'billing_statement' | 'invoice',
): Blob {
  const html = buildClientDocumentHtml(doc, kind)
  return new Blob([html], { type: 'text/html;charset=utf-8' })
}

/** Remember printable blob after Billing PDF / Receipt PDF so compose email can attach the identical file. */
export function rememberClientDocumentHtmlBlob(
  doc: FirmInvoiceDocument,
  kind: 'billing_statement' | 'invoice',
): Blob {
  const blob = createClientDocumentHtmlBlob(doc, kind)
  documentHtmlBlobCache.set(documentCacheKey(doc.invoice.id, kind), blob)
  return blob
}

export function getRememberedClientDocumentHtmlBlob(
  invoiceId: string,
  kind: 'billing_statement' | 'invoice',
): Blob | null {
  return documentHtmlBlobCache.get(documentCacheKey(invoiceId, kind)) ?? null
}

export function createHtmlBlob(html: string): Blob {
  return new Blob([html], { type: 'text/html;charset=utf-8' })
}

export function triggerBrowserFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function printHtmlViaHiddenIframe(html: string): void {
  const iframe = document.createElement('iframe')
  iframe.setAttribute('title', 'Print preview')
  iframe.style.cssText = 'position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none'
  document.body.appendChild(iframe)
  const frameDoc = iframe.contentDocument
  if (!frameDoc) {
    iframe.remove()
    throw new Error('print_iframe_failed')
  }
  frameDoc.open()
  frameDoc.write(html)
  frameDoc.close()
  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    } catch {
      /* user can open downloaded PDF instead */
    }
    window.setTimeout(() => iframe.remove(), 120_000)
  }, 400)
}

/** Opens print dialog for a client-ready billing or invoice document (matches in-app invoice preview layout). */
export function printClientDocumentHtml(html: string, windowTitle?: string): void {
  const blob = createHtmlBlob(html)
  const url = URL.createObjectURL(blob)
  const win = window.open(url, '_blank', 'noopener,noreferrer')
  if (win && windowTitle?.trim()) {
    try {
      win.document.title = windowTitle.trim()
    } catch {
      /* cross-origin timing */
    }
  }
  if (!win) {
    URL.revokeObjectURL(url)
    printHtmlViaHiddenIframe(html)
    return
  }

  win.addEventListener(
    'load',
    () => {
      URL.revokeObjectURL(url)
      win.focus()
      window.setTimeout(() => {
        try {
          win.print()
        } catch {
          /* user can print manually */
        }
      }, 400)
    },
    { once: true },
  )
}

/** Renders billing statement or invoice HTML to a PDF file and downloads it (no pop-up). */
export async function downloadClientDocumentPdfFile(
  doc: FirmInvoiceDocument,
  kind: 'billing_statement' | 'invoice',
): Promise<void> {
  if (!doc.lines.length) throw new Error('billing_document_no_lines')

  let filename: string
  if (kind === 'billing_statement') {
    const bs = doc.invoice.billing_statement_number?.trim()
    if (!bs) throw new Error('billing_statement_not_issued')
    filename = `Billing-${bs}.pdf`
  } else {
    const inv = doc.invoice.invoice_number?.trim()
    if (!inv) throw new Error('invoice_not_issued')
    filename = `Invoice-${inv}.pdf`
  }

  const htmlBlob =
    getRememberedClientDocumentHtmlBlob(doc.invoice.id, kind) ?? rememberClientDocumentHtmlBlob(doc, kind)
  const pdfBlob = await clientDocumentHtmlBlobToPdfBlob(htmlBlob, filename)
  triggerBrowserFileDownload(pdfBlob, filename)
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = reader.result
      if (typeof dataUrl !== 'string') {
        reject(new Error('attachment_encode_failed'))
        return
      }
      const base64 = dataUrl.split(',')[1]
      if (!base64) {
        reject(new Error('attachment_encode_failed'))
        return
      }
      resolve(base64)
    }
    reader.onerror = () => reject(reader.error ?? new Error('attachment_encode_failed'))
    reader.readAsDataURL(blob)
  })
}

function base64ToPdfBlob(base64: string): Blob {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: 'application/pdf' })
}

function waitForImages(root: ParentNode): Promise<void> {
  const images = [...root.querySelectorAll('img')]
  if (!images.length) return Promise.resolve()
  return Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) resolve()
          else {
            img.addEventListener('load', () => resolve(), { once: true })
            img.addEventListener('error', () => resolve(), { once: true })
          }
        }),
    ),
  ).then(() => undefined)
}

/** Browser fallback: load the same HTML blob URL as Billing PDF, then rasterize. */
async function clientDocumentHtmlBlobToPdfBlobBrowser(
  htmlBlob: Blob,
  downloadFilename: string,
): Promise<Blob> {
  const url = URL.createObjectURL(htmlBlob)
  const iframe = document.createElement('iframe')
  iframe.setAttribute('title', 'Document PDF preview')
  iframe.style.cssText =
    'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;visibility:hidden'
  document.body.appendChild(iframe)

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('pdf_render_timeout')), 25_000)
      iframe.onload = () => {
        window.clearTimeout(timer)
        resolve()
      }
      iframe.onerror = () => {
        window.clearTimeout(timer)
        reject(new Error('pdf_iframe_failed'))
      }
      iframe.src = url
    })

    const frameDoc = iframe.contentDocument
    if (!frameDoc) throw new Error('pdf_iframe_failed')

    await waitForImages(frameDoc)
    await new Promise<void>((r) => window.setTimeout(r, 300))

    const pageEl = frameDoc.querySelector('.page')
    const target = (pageEl ?? frameDoc.body) as HTMLElement
    const width = Math.max(target.scrollWidth, 794)

    const html2pdf = (await import('html2pdf.js')).default
    return (await html2pdf()
      .set({
        margin: [10, 10, 10, 10],
        filename: downloadFilename,
        image: { type: 'jpeg', quality: 0.96 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          logging: false,
          width,
          windowWidth: width,
          scrollX: 0,
          scrollY: 0,
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['avoid-all', 'css', 'legacy'] },
      })
      .from(target)
      .outputPdf('blob')) as Blob
  } finally {
    URL.revokeObjectURL(url)
    iframe.remove()
  }
}

/**
 * Converts the Billing PDF HTML blob to a real PDF (Chrome print on Vercel; browser fallback locally).
 */
async function clientDocumentHtmlBlobToPdfBlob(htmlBlob: Blob, downloadFilename: string): Promise<Blob> {
  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData.session?.access_token

  if (token) {
    try {
      const htmlBase64 = await blobToBase64(htmlBlob)
      const res = await fetch('/api/render-client-document-pdf', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ html_base64: htmlBase64 }),
      })
      if (res.ok) {
        const json = (await res.json()) as { pdf_base64?: string }
        if (json.pdf_base64) return base64ToPdfBlob(json.pdf_base64)
      }
    } catch {
      /* use browser fallback */
    }
  }

  return clientDocumentHtmlBlobToPdfBlobBrowser(htmlBlob, downloadFilename)
}

/** Email attachment — same HTML as Billing PDF, converted to PDF. */
export async function createBillingStatementPdfAttachment(
  doc: FirmInvoiceDocument,
): Promise<{ filename: string; content: string }> {
  const bs = doc.invoice.billing_statement_number?.trim()
  if (!bs) throw new Error('billing_statement_not_issued')
  if (!doc.lines.length) throw new Error('billing_document_no_lines')

  const htmlBlob =
    getRememberedClientDocumentHtmlBlob(doc.invoice.id, 'billing_statement') ??
    createClientDocumentHtmlBlob(doc, 'billing_statement')
  const filename = `Billing-${bs}.pdf`
  const pdfBlob = await clientDocumentHtmlBlobToPdfBlob(htmlBlob, filename)
  const content = await blobToBase64(pdfBlob)
  return { filename, content }
}

/** Formal invoice / receipt PDF for client email. */
export async function createInvoicePdfAttachment(
  doc: FirmInvoiceDocument,
): Promise<{ filename: string; content: string }> {
  const inv = doc.invoice.invoice_number?.trim()
  if (!inv) throw new Error('invoice_not_issued')
  if (!doc.lines.length) throw new Error('billing_document_no_lines')

  const htmlBlob =
    getRememberedClientDocumentHtmlBlob(doc.invoice.id, 'invoice') ??
    createClientDocumentHtmlBlob(doc, 'invoice')
  const filename = `Invoice-${inv}.pdf`
  const pdfBlob = await clientDocumentHtmlBlobToPdfBlob(htmlBlob, filename)
  const content = await blobToBase64(pdfBlob)
  return { filename, content }
}