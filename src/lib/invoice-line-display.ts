/** Raw invoice line fields used for statement/PDF column formatting. */
export type InvoiceLineQuantityFields = {
  quantity_hours: number
  unit_price: number
  line_total: number
  time_entry_id?: string | null
  expense_id?: string | null
}

/** Time rows are stored as fractional hours (e.g. 1 min → 0.0167). Expenses use qty 1. */
export function isBillableTimeInvoiceLine(line: InvoiceLineQuantityFields): boolean {
  if (line.time_entry_id) return true
  if (line.expense_id) return false
  const hours = Number(line.quantity_hours)
  const rate = Number(line.unit_price)
  const total = Number(line.line_total)
  if (hours === 1 && Math.abs(rate - total) < 0.01) return false
  return Math.abs(hours * rate - total) < 0.02
}

export function invoiceLineMinutes(line: InvoiceLineQuantityFields): number {
  return Math.round(Number(line.quantity_hours) * 60)
}

export function invoiceLineTableCells(line: InvoiceLineQuantityFields): {
  quantityDisplay: string
  unitDisplay: string
  amount: number
} {
  const amount = Number(line.line_total)
  if (isBillableTimeInvoiceLine(line)) {
    return {
      quantityDisplay: String(invoiceLineMinutes(line)),
      unitDisplay: 'rate',
      amount,
    }
  }
  return {
    quantityDisplay: String(Number(line.quantity_hours)),
    unitDisplay: 'flat',
    amount,
  }
}