import { Select } from '@/components/ui/select'
import { FIRM_BRAND_PALETTES, getFirmBrandPalette } from '@/lib/firm-brand-palettes'

export function FirmBrandPalettePicker({
  value,
  disabled,
  onChange,
}: {
  value: string
  disabled?: boolean
  onChange: (paletteId: string) => void
}) {
  const selected = getFirmBrandPalette(value)
  const { midnightNavy, mutedGold, warmIvory, slateTeal } = selected.colors

  return (
    <div className="space-y-2">
      <Select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        {FIRM_BRAND_PALETTES.map((palette) => (
          <option key={palette.id} value={palette.id}>
            {palette.name}
          </option>
        ))}
      </Select>
      <div className="flex items-center gap-2">
        {[midnightNavy, mutedGold, warmIvory, slateTeal].map((hex) => (
          <span
            key={hex}
            className="h-5 w-5 shrink-0 rounded border border-black/10"
            style={{ backgroundColor: hex }}
            aria-hidden
          />
        ))}
        <span className="text-[11px] text-muted">{selected.description}</span>
      </div>
    </div>
  )
}