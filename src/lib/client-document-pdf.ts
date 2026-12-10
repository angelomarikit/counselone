import type { FirmInvoiceDocument } from '@/features/finance/invoice-document'
import { formatMoney } from '@/lib/money'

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
  const matterLabel = doc.matter ? `${doc.matter.reference_number} — ${doc.matter.title}` : '—'

  const subtotal = Number(doc.invoice.subtotal)
  const taxAmount = Number(doc.invoice.tax_amount)
  const total = Number(doc.invoice.total)
  const amountPaid = Number(doc.invoice.amount_paid)
  const balance = Math.max(total - amountPaid, 0)

  const lineRows = doc.lines
    .map((l) => {
      const qty = Number(l.quantity_hours)
      const unit = Number(l.unit_price)
      const lineTotal = Number(l.line_total)
      return `<tr>
        <td class="desc">${escapeHtml(l.description)}</td>
        <td class="num">${escapeHtml(String(qty))}</td>
        <td class="num">${escapeHtml(formatMoney(unit, cur))}</td>
        <td class="num">${escapeHtml(formatMoney(lineTotal, cur))}</td>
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

  const paidRows =
    kind === 'invoice' && amountPaid > 0
      ? `
      <div class="totals-row muted">
        <span>Paid</span>
        <span class="num">${escapeHtml(formatMoney(amountPaid, cur))}</span>
      </div>`
      : ''

  const balanceRow =
    kind === 'invoice' && balance > 0 && amountPaid > 0
      ? `
      <div class="totals-row">
        <span>Balance due</span>
        <span class="num">${escapeHtml(formatMoney(balance, cur))}</span>
      </div>`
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
    box-sizing: border-box;
  }
  .page {
    max-width: 210mm;
    margin: 0 auto;
    padding: 40px 48px 32px;
    box-sizing: border-box;
  }
  header.doc-header {
    display: flex;
    justify-content: space-between;
    gap: 24px;
    border-bottom: 1px solid #e2e0db;
    padding-bottom: 24px;
  }
  .brand { display: flex; gap: 16px; min-width: 0; }
  .logo-img, .logo-fallback {
    width: 64px; height: 64px; flex-shrink: 0;
    border-radius: 8px; border: 1px solid #e2e0db;
    object-fit: contain; background: #fff;
  }
  .logo-fallback {
    display: flex; align-items: center; justify-content: center;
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
  .doc-meta { text-align: right; flex-shrink: 0; }
  .doc-meta .kind {
    font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #6b7280; margin: 0;
  }
  .doc-meta .number {
    font-family: Georgia, "Times New Roman", serif;
    font-size: 18px; font-weight: 600; margin: 4px 0 0;
  }
  .doc-meta .dates { margin: 12px 0 0; font-size: 13px; color: #6b7280; }
  .doc-meta .dates p { margin: 2px 0; }
  .parties {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    margin-top: 24px;
  }
  .label {
    font-size: 11px; font-weight: 600; text-transform: uppercase;
    letter-spacing: 0.04em; color: #6b7280; margin: 0 0 4px;
  }
  .party-name { font-weight: 500; margin: 0; }
  .party-detail { margin: 2px 0 0; color: #6b7280; }
  table.lines {
    width: 100%; border-collapse: collapse; margin-top: 32px;
    page-break-inside: auto;
  }
  table.lines thead tr { border-bottom: 1px solid #e2e0db; }
  table.lines th {
    text-align: left; font-size: 11px; font-weight: 600;
    text-transform: uppercase; letter-spacing: 0.04em; color: #6b7280;
    padding: 8px 8px 8px 0;
  }
  table.lines th.num, table.lines td.num { text-align: right; padding-right: 0; padding-left: 8px; }
  table.lines tbody tr { border-bottom: 1px solid rgba(226, 224, 219, 0.6); }
  table.lines td { padding: 12px 8px 12px 0; vertical-align: top; }
  table.lines td.desc { padding-right: 12px; }
  .totals-wrap { display: flex; justify-content: flex-end; margin-top: 24px; page-break-inside: avoid; }
  .totals { width: 256px; font-size: 13px; }
  .totals-row { display: flex; justify-content: space-between; margin-bottom: 8px; }
  .totals-row.muted { color: #6b7280; }
  .totals-row.grand {
    border-top: 1px solid #e2e0db; padding-top: 8px; margin-top: 4px;
    font-weight: 600;
  }
  .notes { margin-top: 24px; page-break-inside: avoid; }
  .footer {
    margin-top: 32px; padding-top: 16px; border-top: 1px solid #f0eeea;
    font-size: 10px; color: #9ca3af; page-break-inside: avoid;
  }
  @media print {
    @page { size: A4; margin: 12mm; }
    .page { padding: 0; max-width: none; }
  }
</style></head><body>
  <div class="page">
    <header class="doc-header">
      <div class="brand">
        ${logoBlock}
        <div>
          <p class="issuer-name">${escapeHtml(issuerName)}</p>
          ${displayName ? `<p class="trade-name">${escapeHtml(displayName)}</p>` : ''}
          ${tinLine}
        </div>
      </div>
      <div class="doc-meta">
        <p class="kind">${escapeHtml(docKindLabel)}</p>
        <p class="number">${escapeHtml(docNumber)}</p>
        <div class="dates">
          <p>${escapeHtml(dateLabel)}: ${escapeHtml(issueDate)}</p>
          <p>Due date: ${escapeHtml(doc.invoice.due_date ?? '—')}</p>
        </div>
      </div>
    </header>

    <section class="parties">
      <div>
        <p class="label">Bill to</p>
        <p class="party-name">${escapeHtml(clientName)}</p>
        <p class="party-detail">${escapeHtml(clientAddr)}</p>
      </div>
      <div>
        <p class="label">Matter</p>
        <p class="party-name">${escapeHtml(matterLabel)}</p>
      </div>
    </section>

    <table class="lines">
      <thead>
        <tr>
          <th>Description</th>
          <th class="num">Qty</th>
          <th class="num">Unit</th>
          <th class="num">Amount</th>
        </tr>
      </thead>
      <tbody>${lineRows}</tbody>
    </table>

    <div class="totals-wrap">
      <div class="totals">
        <div class="totals-row muted">
          <span>Subtotal</span>
          <span class="num">${escapeHtml(formatMoney(subtotal, cur))}</span>
        </div>
        <div class="totals-row muted">
          <span>Tax</span>
          <span class="num">${escapeHtml(taxDisplay)}</span>
        </div>
        <div class="totals-row grand">
          <span>${escapeHtml(totalLabel)}</span>
          <span class="num">${escapeHtml(formatMoney(total, cur))}</span>
        </div>
        ${paidRows}
        ${balanceRow}
      </div>
    </div>

    ${notesBlock}

    <p class="footer">Generated ${escapeHtml(generated)} · Verify amounts before sharing with the client.</p>
  </div>
</body></html>`
}

/** Opens print dialog for a client-ready billing or invoice document (matches in-app invoice preview layout). */
export function printClientDocumentHtml(html: string, windowTitle?: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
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
    throw new Error('popup_blocked')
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

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = reader.result
      if (typeof dataUrl !== 'string') {
        reject(new Error('pdf_encode_failed'))
        return
      }
      const base64 = dataUrl.split(',')[1]
      if (!base64) {
        reject(new Error('pdf_encode_failed'))
        return
      }
      resolve(base64)
    }
    reader.onerror = () => reject(reader.error ?? new Error('pdf_encode_failed'))
    reader.readAsDataURL(blob)
  })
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

/**
 * Same HTML as Billing PDF / Print — load full document in iframe so CSS applies, then rasterize.
 * (html2pdf from string skips &lt;style&gt; and looks like plain text.)
 */
async function printableHtmlToPdfBlob(html: string, downloadFilename: string): Promise<Blob> {
  const iframe = document.createElement('iframe')
  iframe.setAttribute('title', 'Document PDF preview')
  iframe.style.cssText =
    'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;visibility:hidden'
  document.body.appendChild(iframe)

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('pdf_render_timeout')), 20000)
      iframe.onload = () => {
        window.clearTimeout(timer)
        resolve()
      }
      iframe.onerror = () => {
        window.clearTimeout(timer)
        reject(new Error('pdf_iframe_failed'))
      }
      iframe.srcdoc = html
    })

    const frameDoc = iframe.contentDocument
    if (!frameDoc) throw new Error('pdf_iframe_failed')

    await waitForImages(frameDoc)
    await new Promise<void>((r) => window.setTimeout(r, 200))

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
    iframe.remove()
  }
}

/** Renders billing statement HTML to a PDF attachment for client email (Resend base64). */
export async function createBillingStatementPdfAttachment(
  doc: FirmInvoiceDocument,
): Promise<{ filename: string; content: string }> {
  const bs = doc.invoice.billing_statement_number?.trim()
  if (!bs) throw new Error('billing_statement_not_issued')
  if (!doc.lines.length) throw new Error('billing_document_no_lines')

  const html = buildClientDocumentHtml(doc, 'billing_statement')
  const filename = `Billing-${bs}.pdf`
  const blob = await printableHtmlToPdfBlob(html, filename)
  const content = await blobToBase64(blob)
  return { filename, content }
}

/** Formal invoice / receipt PDF for client email after payment. */
export async function createInvoicePdfAttachment(
  doc: FirmInvoiceDocument,
): Promise<{ filename: string; content: string }> {
  const inv = doc.invoice.invoice_number?.trim()
  if (!inv) throw new Error('invoice_not_issued')
  if (!doc.lines.length) throw new Error('billing_document_no_lines')

  const html = buildClientDocumentHtml(doc, 'invoice')
  const filename = `Invoice-${inv}.pdf`
  const blob = await printableHtmlToPdfBlob(html, filename)
  const content = await blobToBase64(blob)
  return { filename, content }
}