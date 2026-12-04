import { supabase } from '@/lib/supabase'
import { formatUserError } from '@/lib/user-messages'

const BUCKET = 'firm-documents'
const MAX_BYTES = 50 * 1024 * 1024

type RegisterUploadRow = {
  document_id: string
  version_id: string
  storage_path: string
  version_number: number
  is_new_document: boolean
}

export async function uploadDocumentFile(params: {
  firmId: string
  file: File
  title: string
  folderId?: string | null
  matterId?: string | null
  clientContactId?: string | null
  description?: string
  versionNotes?: string
  isNewVersionForDocumentId?: string
}) {
  if (params.file.size > MAX_BYTES) {
    throw new Error('File exceeds the 50 MB limit.')
  }

  const { data: user } = await supabase.auth.getUser()
  if (!user.user?.id) throw new Error('Sign in required')

  const { data: regData, error: regErr } = await supabase.rpc('register_document_upload', {
    p_firm_id: params.firmId,
    p_title: params.title.trim() || params.file.name.replace(/\.[^.]+$/, ''),
    p_file_name: params.file.name,
    p_mime_type: params.file.type || null,
    p_byte_size: params.file.size,
    p_folder_id: params.folderId ?? null,
    p_matter_id: params.matterId ?? null,
    p_client_contact_id: params.clientContactId ?? null,
    p_description: params.description?.trim() || null,
    p_version_notes: params.versionNotes?.trim() || null,
    p_existing_document_id: params.isNewVersionForDocumentId ?? null,
  })

  if (regErr) throw formatUploadError(regErr, 'Could not register upload.')

  const reg = regData as RegisterUploadRow | null
  if (!reg?.document_id || !reg.version_id || !reg.storage_path) {
    throw new Error('Invalid response from register_document_upload.')
  }

  const { document_id: documentId, version_id: versionId, storage_path: storagePath } = reg

  const { error: uploadErr } = await supabase.storage.from(BUCKET).upload(storagePath, params.file, {
    cacheControl: '3600',
    upsert: false,
    contentType: params.file.type || undefined,
  })

  if (uploadErr) {
    await supabase.rpc('complete_document_version_upload', {
      p_firm_id: params.firmId,
      p_version_id: versionId,
      p_success: false,
    })
    const detail =
      uploadErr.message.includes('mime') || uploadErr.message.includes('payload')
        ? 'File type may not be allowed (PDF, Word, Excel, plain text, JPEG, PNG up to 50 MB).'
        : uploadErr.message
    throw new Error(detail)
  }

  const { error: completeErr } = await supabase.rpc('complete_document_version_upload', {
    p_firm_id: params.firmId,
    p_version_id: versionId,
    p_success: true,
  })
  if (completeErr) throw formatUploadError(completeErr, 'File uploaded but could not finalize version.')

  await supabase.rpc('log_audit_event', {
    p_firm_id: params.firmId,
    p_action: params.isNewVersionForDocumentId ? 'document.version_added' : 'document.created',
    p_entity_type: 'document',
    p_entity_id: documentId,
    p_metadata: { version_id: versionId, file_name: params.file.name },
  })

  return { documentId, versionId }
}

export async function downloadDocument(storagePath: string, fileName: string) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(storagePath, 120)
  if (error) throw error
  const link = document.createElement('a')
  link.href = data.signedUrl
  link.download = fileName
  link.rel = 'noopener'
  link.click()
}

function formatUploadError(
  err: { message?: string; code?: string; details?: string; hint?: string },
  fallback: string,
) {
  return new Error(formatUserError(err, fallback))
}