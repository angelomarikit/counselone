import type { ManualPaymentMethodConfig } from '@/features/manual-payments/manual-payment-types'

const METHODS_KEY = 'counselone-platform-payment-methods-v1'
const SUBMISSIONS_KEY = 'counselone-manual-payment-submissions-v1'

export const MANUAL_PAYMENT_PHASE1_NOTICE =
  'Manual payments — your CounselOne subscription becomes active after our team approves your proof. We do not use card or automated payment gateways for platform billing in this release.'

/** Shown when Supabase RPCs are unavailable (local preview fallback). */
export const MANUAL_PAYMENT_OFFLINE_NOTICE =
  'Could not reach payment services. Showing local preview data only — changes will not persist until the database is connected.'

const DEFAULT_METHODS: ManualPaymentMethodConfig[] = [
  {
    id: 'gcash',
    type: 'gcash',
    name: 'GCash',
    accountHolder: '',
    accountNumber: '',
    instructions:
      'Scan the QR code using GCash. After payment, upload your screenshot and provide the reference number.',
    sortOrder: 1,
    enabled: true,
  },
  {
    id: 'maya',
    type: 'maya',
    name: 'Maya',
    accountHolder: '',
    accountNumber: '',
    instructions: 'Pay via Maya and upload proof with the transaction reference.',
    sortOrder: 2,
    enabled: true,
  },
  {
    id: 'qrph',
    type: 'qrph',
    name: 'QR Ph',
    accountHolder: '',
    accountNumber: '',
    instructions: 'Scan QR Ph with your supported banking app.',
    sortOrder: 3,
    enabled: true,
  },
  {
    id: 'bank',
    type: 'bank',
    name: 'Bank Transfer',
    accountHolder: '',
    accountNumber: '',
    bankName: '',
    instructions: 'Transfer to the account below and include your firm name in the deposit slip reference.',
    sortOrder: 4,
    enabled: false,
  },
]

export function loadPaymentMethods(): ManualPaymentMethodConfig[] {
  try {
    const raw = sessionStorage.getItem(METHODS_KEY)
    if (!raw) return DEFAULT_METHODS.map((m) => ({ ...m }))
    const parsed = JSON.parse(raw) as ManualPaymentMethodConfig[]
    return parsed.length ? parsed : DEFAULT_METHODS.map((m) => ({ ...m }))
  } catch {
    return DEFAULT_METHODS.map((m) => ({ ...m }))
  }
}

export function savePaymentMethods(methods: ManualPaymentMethodConfig[]) {
  sessionStorage.setItem(METHODS_KEY, JSON.stringify(methods))
}

export function loadEnabledPaymentMethods(): ManualPaymentMethodConfig[] {
  return loadPaymentMethods()
    .filter((m) => m.enabled && !m.archived)
    .sort((a, b) => a.sortOrder - b.sortOrder)
}

export function loadPaymentSubmissions(): import('@/features/manual-payments/manual-payment-types').ManualPaymentSubmission[] {
  try {
    const raw = sessionStorage.getItem(SUBMISSIONS_KEY)
    return raw ? (JSON.parse(raw) as import('@/features/manual-payments/manual-payment-types').ManualPaymentSubmission[]) : []
  } catch {
    return []
  }
}

export function savePaymentSubmissions(
  rows: import('@/features/manual-payments/manual-payment-types').ManualPaymentSubmission[],
) {
  sessionStorage.setItem(SUBMISSIONS_KEY, JSON.stringify(rows))
}

export function appendPaymentSubmission(
  row: import('@/features/manual-payments/manual-payment-types').ManualPaymentSubmission,
) {
  const next = [row, ...loadPaymentSubmissions()]
  savePaymentSubmissions(next)
  return row
}