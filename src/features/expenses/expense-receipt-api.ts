import { supabase } from '@/lib/supabase'
import { formatUserError } from '@/lib/user-messages'

const BUCKET = 'firm-expense-receipts'
const MAX_BYTES = 10 * 1024 * 1024
const ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp'

export type ExpenseAttachmentRow = {
  id: string
  expense_id: string
  file_name: string
  storage_path: string
  byte_size: number
  mime_type: string | null
  created_at: string
}

export function expenseReceiptAcceptAttr(): string {
  return ACCEPT
}

export function validateExpenseReceiptFile(file: File): string | null {
  if (file.size > MAX_BYTES) return 'Each receipt must be 10 MB or less.'
  const type = file.type || ''
  if (type && !ACCEPT.split(',').includes(type)) {
    return 'Use PDF, JPEG, PNG, or WebP for receipts.'
  }
  return null
}

type RegisterRow = { attachment_id: string; storage_path: string }

export async function uploadExpenseReceipt(params: { firmId: string; expenseId: string; file: File }) {
  const validation = validateExpenseReceiptFile(params.file)
  if (validation) throw new Error(validation)

  const { data: regData, error: regErr } = await supabase.rpc('register_expense_receipt_upload', {
    p_firm_id: params.firmId,
    p_expense_id: params.expenseId,
    p_file_name: params.file.name,
    p_byte_size: params.file.size,
    p_mime_type: params.file.type || null,
  })

  if (regErr) throw new Error(formatUserError(regErr, 'Could not attach receipt.'))

  const reg = regData as RegisterRow | null
  if (!reg?.attachment_id || !reg.storage_path) {
    throw new Error('Invalid response from register_expense_receipt_upload.')
  }

  const { error: uploadErr } = await supabase.storage.from(BUCKET).upload(reg.storage_path, params.file, {
    cacheControl: '3600',
    upsert: false,
    contentType: params.file.type || undefined,
  })

  if (uploadErr) {
    await supabase.rpc('complete_expense_receipt_upload', {
      p_firm_id: params.firmId,
      p_attachment_id: reg.attachment_id,
      p_success: false,
    })
    const detail =
      uploadErr.message.includes('mime') || uploadErr.message.includes('payload')
        ? 'File type may not be allowed (PDF, JPEG, PNG, WebP up to 10 MB).'
        : uploadErr.message
    throw new Error(detail)
  }

  const { error: completeErr } = await supabase.rpc('complete_expense_receipt_upload', {
    p_firm_id: params.firmId,
    p_attachment_id: reg.attachment_id,
    p_success: true,
  })
  if (completeErr) throw new Error(formatUserError(completeErr, 'Uploaded but could not finalize receipt.'))

  return reg.attachment_id
}

export async function downloadExpenseReceipt(storagePath: string, fileName: string) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(storagePath, 120)
  if (error) throw error
  const link = document.createElement('a')
  link.href = data.signedUrl
  link.download = fileName
  link.rel = 'noopener'
  link.target = '_blank'
  link.click()
}

export async function fetchExpenseAttachments(firmId: string, expenseIds: string[]): Promise<ExpenseAttachmentRow[]> {
  if (!expenseIds.length) return []
  const { data, error } = await supabase
    .from('expense_attachments')
    .select('id, expense_id, file_name, storage_path, byte_size, mime_type, created_at')
    .eq('firm_id', firmId)
    .in('expense_id', expenseIds)
    .eq('upload_status', 'ready')
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []) as ExpenseAttachmentRow[]
}