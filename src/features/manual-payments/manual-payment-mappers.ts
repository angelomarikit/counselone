import type { DbPaymentMethod, DbPaymentSubmissionRow } from '@/features/manual-payments/manual-payment-api'
import { supabase } from '@/lib/supabase'
import type {
  ManualPaymentMethodConfig,
  ManualPaymentMethodType,
  ManualPaymentStatus,
  ManualPaymentSubmission,
} from '@/features/manual-payments/manual-payment-types'

export function phpToMinor(php: number): number {
  return Math.round(Number(php) * 100)
}

export function minorToPhp(minor: number): number {
  return minor / 100
}

export function mapDbMethodToConfig(row: DbPaymentMethod): ManualPaymentMethodConfig {
  const qrImageUrl = row.qr_storage_path
    ? supabase.storage.from('platform-payment-qr').getPublicUrl(row.qr_storage_path).data.publicUrl
    : undefined
  return {
    id: row.id,
    type: row.method_type as ManualPaymentMethodType,
    name: row.name,
    accountHolder: row.account_holder,
    accountNumber: row.account_number,
    bankName: row.bank_name ?? undefined,
    instructions: row.instructions,
    notes: row.notes ?? undefined,
    sortOrder: row.sort_order,
    enabled: row.enabled,
    archived: row.archived,
    qrImageUrl,
    qrStoragePath: row.qr_storage_path ?? undefined,
  }
}

export function mapListRowToSubmission(row: DbPaymentSubmissionRow): ManualPaymentSubmission {
  return {
    id: row.id,
    reference: row.reference,
    firmId: row.firm_id,
    firmName: row.firm_name ?? '—',
    planId: row.plan_id,
    planName: row.plan_name,
    billingCycle: row.billing_cycle as 'monthly' | 'annual',
    paymentMethodId: '',
    paymentMethodName: row.payment_method_name,
    senderName: row.sender_name ?? '',
    transactionRef: row.transaction_ref,
    expectedAmountMinor: phpToMinor(row.expected_amount_php),
    submittedAmountMinor: phpToMinor(row.submitted_amount_php),
    currency: 'PHP',
    paidAt: typeof row.paid_on === 'string' ? row.paid_on.slice(0, 10) : String(row.paid_on),
    submittedAt: row.submitted_at ?? row.created_at ?? new Date().toISOString(),
    status: row.status as ManualPaymentStatus,
    proofFileName: row.proof_file_name ?? undefined,
    proofStoragePath: row.proof_storage_path ?? undefined,
    adminRemarks: row.admin_remarks ?? undefined,
    reviewedAt: row.reviewed_at ?? undefined,
    remarks: row.remarks ?? undefined,
    invoiceRef: row.invoice_number ?? undefined,
  }
}

/** Full `platform_payment_submissions` row from firm_get_payment_submission */
export function mapFirmSubmissionRow(row: Record<string, unknown>): ManualPaymentSubmission {
  const expected = Number(row.expected_amount_php ?? 0)
  const submitted = Number(row.submitted_amount_php ?? 0)
  return {
    id: String(row.id),
    reference: String(row.reference),
    firmId: String(row.firm_id),
    firmName: '—',
    planId: String(row.plan_id),
    planName: String(row.plan_name),
    billingCycle: String(row.billing_cycle) as 'monthly' | 'annual',
    paymentMethodId: String(row.payment_method_id ?? ''),
    paymentMethodName: String(row.payment_method_name ?? ''),
    senderName: String(row.sender_name ?? ''),
    transactionRef: String(row.transaction_ref ?? ''),
    expectedAmountMinor: phpToMinor(expected),
    submittedAmountMinor: phpToMinor(submitted),
    currency: 'PHP',
    paidAt: String(row.paid_on ?? '').slice(0, 10),
    submittedAt: String(row.created_at ?? new Date().toISOString()),
    status: row.status as ManualPaymentStatus,
    proofFileName: row.proof_file_name ? String(row.proof_file_name) : undefined,
    remarks: row.remarks ? String(row.remarks) : undefined,
    adminRemarks: row.admin_remarks ? String(row.admin_remarks) : undefined,
    reviewedAt: row.reviewed_at ? String(row.reviewed_at) : undefined,
    invoiceRef: row.invoice_number ? String(row.invoice_number) : undefined,
  }
}

export function mapConfigToUpsert(
  m: ManualPaymentMethodConfig,
  qrStoragePath?: string | null,
): Parameters<typeof import('@/features/manual-payments/manual-payment-api').upsertPlatformPaymentMethod>[0] {
  return {
    id: uuidLike(m.id) ? m.id : null,
    method_type: m.type,
    name: m.name,
    account_holder: m.accountHolder,
    account_number: m.accountNumber,
    bank_name: m.bankName ?? null,
    instructions: m.instructions,
    notes: m.notes ?? null,
    sort_order: m.sortOrder,
    enabled: m.enabled,
    archived: m.archived ?? false,
    qr_storage_path: qrStoragePath !== undefined ? qrStoragePath : m.qrStoragePath ?? null,
  }
}

function uuidLike(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
}