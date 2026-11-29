export type ManualPaymentStatus =
  | 'pending_verification'
  | 'under_review'
  | 'info_required'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'reversed'

export type ManualPaymentMethodType = 'gcash' | 'maya' | 'qrph' | 'bank' | 'custom'

export type ManualPaymentMethodConfig = {
  id: string
  type: ManualPaymentMethodType
  name: string
  accountHolder: string
  accountNumber: string
  bankName?: string
  instructions: string
  notes?: string
  sortOrder: number
  enabled: boolean
  archived?: boolean
  /** Data URL or remote URL for QR preview — configured by Super Admin only */
  qrImageUrl?: string
  /** Supabase storage path when loaded from the database */
  qrStoragePath?: string
}

export type ManualPaymentSubmission = {
  id: string
  reference: string
  firmId: string
  firmName: string
  planId: string
  planName: string
  billingCycle: 'monthly' | 'annual'
  paymentMethodId: string
  paymentMethodName: string
  senderName: string
  transactionRef: string
  expectedAmountMinor: number
  submittedAmountMinor: number
  currency: 'PHP'
  paidAt: string
  submittedAt: string
  status: ManualPaymentStatus
  proofFileName?: string
  proofStoragePath?: string
  remarks?: string
  adminRemarks?: string
  reviewedAt?: string
  invoiceRef?: string
}

export const PAYMENT_STATUS_LABEL: Record<ManualPaymentStatus, string> = {
  pending_verification: 'Pending verification',
  under_review: 'Under review',
  info_required: 'Additional information required',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  reversed: 'Reversed',
}