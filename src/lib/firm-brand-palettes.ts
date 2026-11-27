export type FirmBrandColors = {
  midnightNavy: string
  mutedGold: string
  warmIvory: string
  slateTeal: string
}

export type FirmBrandPalette = {
  id: string
  name: string
  description: string
  colors: FirmBrandColors
}

export const DEFAULT_BRAND_PALETTE_ID = 'counselone'

export const FIRM_BRAND_PALETTES: FirmBrandPalette[] = [
  {
    id: 'counselone',
    name: 'CounselOne Classic',
    description: 'Official Midnight Navy, Muted Gold, Warm Ivory, Slate Teal',
    colors: {
      midnightNavy: '#172B3A',
      mutedGold: '#B89A62',
      warmIvory: '#F4F2ED',
      slateTeal: '#344B50',
    },
  },
  {
    id: 'heritage',
    name: 'Heritage Chamber',
    description: 'Deep walnut navy with antique bronze accents',
    colors: {
      midnightNavy: '#1E2A38',
      mutedGold: '#C4A35A',
      warmIvory: '#F6F1E8',
      slateTeal: '#3D4F5C',
    },
  },
  {
    id: 'forest',
    name: 'Forest Counsel',
    description: 'Forest green authority with warm parchment',
    colors: {
      midnightNavy: '#1A2F2A',
      mutedGold: '#B8956B',
      warmIvory: '#F3F0E6',
      slateTeal: '#3A5C54',
    },
  },
  {
    id: 'burgundy',
    name: 'Burgundy Chamber',
    description: 'Burgundy formal with soft gold highlights',
    colors: {
      midnightNavy: '#3B1F2B',
      mutedGold: '#C9A86A',
      warmIvory: '#FAF4F0',
      slateTeal: '#5C3D4A',
    },
  },
  {
    id: 'arctic',
    name: 'Arctic Legal',
    description: 'Cool blue-grey with steel and silver gold',
    colors: {
      midnightNavy: '#1C2838',
      mutedGold: '#9EADB8',
      warmIvory: '#F2F5F7',
      slateTeal: '#3E5C6E',
    },
  },
  {
    id: 'obsidian',
    name: 'Obsidian & Gold',
    description: 'High-contrast charcoal with bright gold',
    colors: {
      midnightNavy: '#121820',
      mutedGold: '#D4AF37',
      warmIvory: '#F5F2EA',
      slateTeal: '#2C3E45',
    },
  },
  {
    id: 'pacific',
    name: 'Pacific Practice',
    description: 'Ocean navy with warm sand ivory',
    colors: {
      midnightNavy: '#0F2B3D',
      mutedGold: '#C2A878',
      warmIvory: '#F7F3EB',
      slateTeal: '#2E5F6B',
    },
  },
]

const paletteMap = new Map(FIRM_BRAND_PALETTES.map((p) => [p.id, p]))

export function getFirmBrandPalette(id?: string | null): FirmBrandPalette {
  if (!id) return paletteMap.get(DEFAULT_BRAND_PALETTE_ID)!
  return paletteMap.get(id) ?? paletteMap.get(DEFAULT_BRAND_PALETTE_ID)!
}

export function applyFirmBrandToDocument(paletteId?: string | null) {
  const palette = getFirmBrandPalette(paletteId)
  const root = document.documentElement
  root.style.setProperty('--color-midnight-navy', palette.colors.midnightNavy)
  root.style.setProperty('--color-muted-gold', palette.colors.mutedGold)
  root.style.setProperty('--color-warm-ivory', palette.colors.warmIvory)
  root.style.setProperty('--color-slate-teal', palette.colors.slateTeal)
  root.dataset.firmPalette = palette.id
}

export function clearFirmBrandFromDocument() {
  applyFirmBrandToDocument(DEFAULT_BRAND_PALETTE_ID)
  delete document.documentElement.dataset.firmPalette
}