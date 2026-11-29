import { supabase } from '@/lib/supabase'

export type DbPaymentMethod = {
  id: string
  method_type: string
  name: string
  account_holder: string
  account_number: string
  bank_name: string | null
  instructions: string
  notes?: string | null
  sort_order: number
  enabled: boolean
  archived: boolean
  qr_storage_path: string | null
}

export type DbPaymentSubmissionRow = {
  id: string
  reference: string
  firm_id: string
  firm_name?: string
  plan_id: string
  plan_name: string
  billing_cycle: string
  payment_method_name: string
  expected_amount_php: number
  submitted_amount_php: number
  transaction_ref: string
  paid_on: string
  status: string
  submitted_at?: string
  proof_file_name?: string | null
  proof_storage_path?: string | null
  invoice_id?: string | null
  invoice_number?: string | null
  admin_remarks?: string | null
  reviewed_at?: string | null
  created_at?: string
  sender_name?: string
  remarks?: string | null
}

export async function fetchPlatformPaymentMethods(includeArchived = false) {
  const { data, error } = await supabase.rpc('platform_list_payment_methods', {
    p_include_archived: includeArchived,
  })
  if (error) throw error
  return (data ?? []) as DbPaymentMethod[]
}

export async function upsertPlatformPaymentMethod(payload: {
  id?: string | null
  method_type: string
  name: string
  account_holder?: string
  account_number?: string
  bank_name?: string | null
  instructions?: string
  notes?: string | null
  sort_order?: number
  enabled?: boolean
  archived?: boolean
  qr_storage_path?: string | null
}) {
  const { data, error } = await supabase.rpc('platform_upsert_payment_method', {
    p_id: payload.id ?? null,
    p_method_type: payload.method_type,
    p_name: payload.name,
    p_account_holder: payload.account_holder ?? '',
    p_account_number: payload.account_number ?? '',
    p_bank_name: payload.bank_name ?? undefined,
    p_instructions: payload.instructions ?? '',
    p_notes: payload.notes ?? undefined,
    p_sort_order: payload.sort_order ?? 0,
    p_enabled: payload.enabled ?? false,
    p_archived: payload.archived ?? false,
    p_qr_storage_path: payload.qr_storage_path ?? undefined,
  })
  if (error) throw error
  return data as string
}

export async function archivePlatformPaymentMethod(id: string) {
  const { error } = await supabase.rpc('platform_archive_payment_method', { p_id: id })
  if (error) throw error
}

export function formatSubscriptionPaymentError(message: string): string {
  if (message.includes('payment_method_unavailable')) {
    return 'This payment method is no longer available. Go back to Pay and choose another method.'
  }
  if (message.includes('invalid input syntax for type uuid')) {
    return 'Payment method is out of date. Wait for methods to load, or refresh and select Pay again.'
  }
  if (message.includes('pending_payment_exists')) {
    return 'You already have a payment awaiting verification. Check subscription status before submitting again.'
  }
  if (message.includes('missing_permission')) {
    return 'Only firm admins can submit subscription payments.'
  }
  if (message.includes('not_a_member')) {
    return 'You are not a member of this firm.'
  }
  if (message.includes('platform_admin_required')) {
    return 'Payment could not be recorded (billing configuration). Contact support if this continues after a refresh.'
  }
  if (message.includes('payment_submission_not_found')) {
    return 'Payment was recorded but proof could not be linked. Contact support with your transaction reference.'
  }
  if (message.includes('row-level security') || message.includes('Unauthorized')) {
    return 'Proof upload was blocked. Make sure you are signed in as a firm admin and try again.'
  }
  if (message.includes('mime type') || message.includes('invalid_mime_type')) {
    return 'This file type is not accepted. Use PNG, JPG, WebP, or PDF.'
  }
  if (message.includes('submit_invalid_response')) {
    return 'Payment may have been recorded but the response was unclear. Check subscription status before submitting again.'
  }
  return message
}

function guessProofContentType(file: File): string {
  if (file.type) return file.type
  const n = file.name.toLowerCase()
  if (n.endsWith('.pdf')) return 'application/pdf'
  if (n.endsWith('.png')) return 'image/png'
  if (n.endsWith('.jpg') || n.endsWith('.jpeg')) return 'image/jpeg'
  if (n.endsWith('.webp')) return 'image/webp'
  return 'application/pdf'
}

function safeProofFileName(name: string): string {
  const cleaned = name.replace(/[^\w.\-]+/g, '_')
  return cleaned || 'proof'
}

export function parseSubmitPaymentResult(data: unknown): {
  id: string
  reference: string
  invoice_id?: string
  invoice_number?: string
} {
  let row: unknown = data
  if (typeof data === 'string') {
    try {
      row = JSON.parse(data) as unknown
    } catch {
      throw new Error('submit_invalid_response')
    }
  }
  if (!row || typeof row !== 'object' || !('reference' in row)) {
    throw new Error('submit_invalid_response')
  }
  const ref = (row as { reference: unknown }).reference
  if (typeof ref !== 'string' || !ref.trim()) throw new Error('submit_invalid_response')
  return row as { id: string; reference: string; invoice_id?: string; invoice_number?: string }
}

export function formatPaymentMethodRpcError(message: string): string {
  if (message.includes('payment_method_type_exists')) {
    return 'That processor type is already configured. Edit the existing method or remove it first.'
  }
  if (message.includes('payment_method_not_found')) {
    return 'This payment method no longer exists. Refresh the list.'
  }
  return message
}

export async function fetchEnabledPaymentMethods() {
  const { data, error } = await supabase.rpc('firm_list_enabled_payment_methods')
  if (error) throw error
  return (data ?? []) as DbPaymentMethod[]
}

export async function submitFirmSubscriptionPayment(args: {
  firmId: string
  planId: string
  planName: string
  billingCycle: 'monthly' | 'annual'
  paymentMethodId: string
  senderName: string
  transactionRef: string
  expectedAmountPhp: number
  submittedAmountPhp: number
  paidOn: string
  remarks?: string
  proofFileName?: string
  proofStoragePath?: string
}) {
  const { data, error } = await supabase.rpc('submit_firm_subscription_payment', {
    p_firm_id: args.firmId,
    p_plan_id: args.planId,
    p_plan_name: args.planName,
    p_billing_cycle: args.billingCycle,
    p_payment_method_id: args.paymentMethodId,
    p_sender_name: args.senderName,
    p_transaction_ref: args.transactionRef,
    p_expected_amount_php: args.expectedAmountPhp,
    p_submitted_amount_php: args.submittedAmountPhp,
    p_paid_on: args.paidOn,
    p_remarks: args.remarks ?? undefined,
    p_proof_file_name: args.proofFileName ?? undefined,
    p_proof_storage_path: args.proofStoragePath ?? undefined,
  })
  if (error) throw error
  return parseSubmitPaymentResult(data)
}

export async function uploadPaymentProofDraft(firmId: string, file: File): Promise<string> {
  const draftId = crypto.randomUUID()
  const path = `${firmId}/draft/${draftId}/${safeProofFileName(file.name)}`
  const contentType = guessProofContentType(file)
  const { error } = await supabase.storage.from('platform-payment-proofs').upload(path, file, {
    upsert: false,
    contentType,
  })
  if (error) throw error
  return path
}

/** Upload proof, then record submission (single firm-facing flow). */
export async function submitFirmSubscriptionPaymentWithProof(
  args: Parameters<typeof submitFirmSubscriptionPayment>[0] & { proofFile: File },
) {
  const proofStoragePath = await uploadPaymentProofDraft(args.firmId, args.proofFile)
  return submitFirmSubscriptionPayment({
    ...args,
    proofFileName: args.proofFile.name,
    proofStoragePath,
  })
}

export async function uploadPaymentProof(firmId: string, reference: string, file: File) {
  const path = `${firmId}/${reference}/${safeProofFileName(file.name)}`
  const contentType = guessProofContentType(file)
  const { error } = await supabase.storage.from('platform-payment-proofs').upload(path, file, {
    upsert: false,
    contentType,
  })
  if (error) throw error
  return path
}

export async function attachPaymentProof(firmId: string, reference: string, file: File) {
  const path = await uploadPaymentProof(firmId, reference, file)
  const { error } = await supabase.rpc('firm_attach_payment_proof', {
    p_firm_id: firmId,
    p_reference: reference,
    p_proof_file_name: file.name,
    p_proof_storage_path: path,
  })
  if (error) throw error
  return path
}

export async function getPublicQrUrl(storagePath: string) {
  const { data } = supabase.storage.from('platform-payment-qr').getPublicUrl(storagePath)
  return data.publicUrl
}

export async function uploadPaymentMethodQr(methodId: string, file: File) {
  const path = `${methodId}/${file.name}`
  const { error } = await supabase.storage.from('platform-payment-qr').upload(path, file, { upsert: true })
  if (error) throw error
  return path
}

export async function fetchPlatformPaymentSubmissions(status?: string) {
  const { data, error } = await supabase.rpc('platform_list_payment_submissions', {
    p_status: status ?? undefined,
    p_limit: 200,
  })
  if (error) throw error
  return (data ?? []) as DbPaymentSubmissionRow[]
}

export async function getPaymentProofSignedUrl(storagePath: string, expiresIn = 3600) {
  const { data, error } = await supabase.storage.from('platform-payment-proofs').createSignedUrl(storagePath, expiresIn)
  if (error) throw error
  return data.signedUrl
}

export async function reviewPaymentSubmission(
  submissionId: string,
  action: 'approve' | 'reject' | 'request_info',
  adminRemarks?: string,
) {
  const { data, error } = await supabase.rpc('platform_review_payment_submission', {
    p_submission_id: submissionId,
    p_action: action === 'request_info' ? 'request_info' : action,
    p_admin_remarks: adminRemarks ?? undefined,
  })
  if (error) throw error
  return data as { status: string; subscription_period_ends_at?: string }
}

export async function fetchFirmPaymentSubmission(firmId: string, reference: string) {
  const { data, error } = await supabase.rpc('firm_get_payment_submission', {
    p_firm_id: firmId,
    p_reference: reference,
  })
  if (error) throw error
  return data as DbPaymentSubmissionRow
}