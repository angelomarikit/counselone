export type FinanceExportSection = {
  title: string
  headers: string[]
  rows: (string | number)[][]
}

function escapeCsvCell(value: string | number): string {
  const s = String(value ?? '')
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

/** Excel-compatible UTF-8 CSV download */
export function downloadFinanceExcel(filename: string, sections: FinanceExportSection[]) {
  const lines: string[] = []
  const generated = new Date().toLocaleString('en-PH')
  lines.push(`Generated,${escapeCsvCell(generated)}`)
  lines.push('')

  for (const section of sections) {
    lines.push(escapeCsvCell(section.title))
    lines.push(section.headers.map(escapeCsvCell).join(','))
    for (const row of section.rows) {
      lines.push(row.map(escapeCsvCell).join(','))
    }
    lines.push('')
  }

  const blob = new Blob(['\ufeff', lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

function sectionTableHtml(section: FinanceExportSection): string {
  const head = section.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')
  const body = section.rows
    .map(
      (row) =>
        `<tr>${row.map((c) => `<td>${escapeHtml(String(c))}</td>`).join('')}</tr>`,
    )
    .join('')
  return `<h2>${escapeHtml(section.title)}</h2><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Opens the browser print dialog — user can save as PDF */
export function downloadFinancePdf(title: string, subtitle: string, sections: FinanceExportSection[]) {
  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"/><title>${escapeHtml(title)}</title>
<style>
  html, body { margin: 0; padding: 0; height: auto; min-height: 0; }
  body { font-family: Arial, sans-serif; color: #172B3A; padding: 24px; box-sizing: border-box; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .sub { font-size: 12px; color: #555; margin-bottom: 20px; }
  h2 { font-size: 14px; margin: 20px 0 8px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 12px; page-break-inside: avoid; }
  th, td { border: 1px solid #ddd; padding: 6px 8px; text-align: left; }
  th { background: #f4f2ed; }
  td.num, th.num { text-align: right; }
  .footer { margin-top: 24px; font-size: 10px; color: #777; page-break-inside: avoid; }
  @media print {
    @page { size: auto; margin: 12mm; }
    html, body { height: auto !important; min-height: 0 !important; }
    body { padding: 0; }
  }
</style></head><body>
  <h1>${escapeHtml(title)}</h1>
  <p class="sub">${escapeHtml(subtitle)}</p>
  ${sections.map(sectionTableHtml).join('')}
  <p class="footer">Generated ${escapeHtml(new Date().toLocaleString('en-PH'))} · Verify amounts before sharing with the client.</p>
</body></html>`

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const win = window.open(url, '_blank', 'noopener,noreferrer')
  if (!win) {
    URL.revokeObjectURL(url)
    const iframe = document.createElement('iframe')
    iframe.style.cssText = 'position:fixed;width:0;height:0;border:0;opacity:0'
    document.body.appendChild(iframe)
    const idoc = iframe.contentDocument
    if (!idoc) {
      iframe.remove()
      throw new Error('popup_blocked')
    }
    idoc.open()
    idoc.write(html)
    idoc.close()
    window.setTimeout(() => {
      iframe.contentWindow?.print()
      window.setTimeout(() => iframe.remove(), 120_000)
    }, 350)
    return
  }

  const printWhenReady = () => {
    URL.revokeObjectURL(url)
    win.focus()
    window.setTimeout(() => {
      try {
        win.print()
      } catch {
        /* print may be blocked; content remains visible in the tab */
      }
    }, 350)
  }

  win.addEventListener('load', printWhenReady, { once: true })
}