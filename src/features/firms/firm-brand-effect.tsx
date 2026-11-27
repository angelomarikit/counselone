import { useEffect } from 'react'
import { applyFirmBrandToDocument, clearFirmBrandFromDocument } from '@/lib/firm-brand-palettes'

export function FirmBrandEffect({ paletteId }: { paletteId?: string | null }) {
  useEffect(() => {
    applyFirmBrandToDocument(paletteId)
    return () => clearFirmBrandFromDocument()
  }, [paletteId])

  return null
}