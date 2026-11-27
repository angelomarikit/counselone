import { supabase } from '@/lib/supabase'

export const FIRM_LOGO_BUCKET = 'firm-branding'

const MAX_BYTES = 2 * 1024 * 1024

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
}

export function firmLogoAcceptTypes(): string {
  return Object.keys(MIME_TO_EXT).join(',')
}

export async function uploadFirmLogo(firmId: string, file: File): Promise<string> {
  if (!MIME_TO_EXT[file.type]) {
    throw new Error('Use a PNG, JPEG, WebP, or SVG image (max 2 MB).')
  }
  if (file.size > MAX_BYTES) {
    throw new Error('Logo must be 2 MB or smaller.')
  }

  const ext = MIME_TO_EXT[file.type]
  const storagePath = `${firmId}/logo.${ext}`

  const { error: uploadError } = await supabase.storage.from(FIRM_LOGO_BUCKET).upload(storagePath, file, {
    upsert: true,
    contentType: file.type,
    cacheControl: '86400',
  })

  if (uploadError) {
    throw new Error(uploadError.message)
  }

  const { data } = supabase.storage.from(FIRM_LOGO_BUCKET).getPublicUrl(storagePath)
  return data.publicUrl
}

export async function removeFirmLogoFiles(firmId: string) {
  const { data, error: listError } = await supabase.storage.from(FIRM_LOGO_BUCKET).list(firmId, { limit: 20 })
  if (listError) throw new Error(listError.message)

  const paths = (data ?? [])
    .filter((item) => item.name.startsWith('logo.'))
    .map((item) => `${firmId}/${item.name}`)

  if (paths.length === 0) return

  const { error: removeError } = await supabase.storage.from(FIRM_LOGO_BUCKET).remove(paths)
  if (removeError) throw new Error(removeError.message)
}