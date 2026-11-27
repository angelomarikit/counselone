import { FIRM_BRAND_PALETTES, type FirmBrandPalette } from '@/lib/firm-brand-palettes'
import { cn } from '@/lib/utils'

export function FirmBrandPalettePicker({
  value,
  disabled,
  onChange,
}: {
  value: string
  disabled?: boolean
  onChange: (paletteId: string) => void
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {FIRM_BRAND_PALETTES.map((palette) => (
        <PaletteCard
          key={palette.id}
          palette={palette}
          selected={value === palette.id}
          disabled={disabled}
          onSelect={() => onChange(palette.id)}
        />
      ))}
    </div>
  )
}

function PaletteCard({
  palette,
  selected,
  disabled,
  onSelect,
}: {
  palette: FirmBrandPalette
  selected: boolean
  disabled?: boolean
  onSelect: () => void
}) {
  const { midnightNavy, mutedGold, warmIvory, slateTeal } = palette.colors
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        'rounded-xl border p-3 text-left transition-shadow',
        selected ? 'border-slate-teal ring-2 ring-slate-teal/40 shadow-(--shadow-card)' : 'border-border/80 hover:border-border',
        disabled && 'cursor-not-allowed opacity-60',
      )}
    >
      <div className="flex gap-2">
        {[midnightNavy, mutedGold, warmIvory, slateTeal].map((hex) => (
          <span
            key={hex}
            className="h-8 w-8 shrink-0 rounded-md border border-black/10 shadow-inner"
            style={{ backgroundColor: hex }}
            aria-hidden
          />
        ))}
      </div>
      <p className="mt-2 text-sm font-semibold text-midnight-navy">{palette.name}</p>
      <p className="text-[11px] leading-snug text-muted">{palette.description}</p>
    </button>
  )
}