import { useRef, useState } from 'react'
import { ImageIcon, Trash2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { firmLogoAcceptTypes, removeFirmLogoFiles, uploadFirmLogo } from '@/lib/firm-logo-upload'
import { cn } from '@/lib/utils'

export function FirmLogoUploadField({
  firmId,
  logoUrl,
  disabled,
  cacheBust,
  onLogoUrlChange,
}: {
  firmId: string
  logoUrl: string
  disabled?: boolean
  cacheBust?: string
  onLogoUrlChange: (url: string) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const previewSrc = logoUrl ? (cacheBust ? `${logoUrl}?v=${encodeURIComponent(cacheBust)}` : logoUrl) : ''

  async function handleFile(file: File) {
    setError(null)
    setBusy(true)
    try {
      const url = await uploadFirmLogo(firmId, file)
      onLogoUrlChange(url)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.')
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  async function handleRemove() {
    if (!logoUrl || disabled) return
    setError(null)
    setBusy(true)
    try {
      await removeFirmLogoFiles(firmId)
      onLogoUrlChange('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove logo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      <Label className="flex items-center gap-1.5 text-xs font-medium text-midnight-navy">
        <ImageIcon className="h-3.5 w-3.5 text-muted" aria-hidden />
        Firm logo
      </Label>
      <input
        ref={inputRef}
        type="file"
        accept={firmLogoAcceptTypes()}
        className="sr-only"
        disabled={disabled || busy}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void handleFile(file)
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled || busy}
          loading={busy}
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="h-4 w-4" aria-hidden />
          {logoUrl ? 'Replace logo' : 'Upload logo'}
        </Button>
        {logoUrl ? (
          <Button type="button" variant="ghost" size="sm" disabled={disabled || busy} onClick={() => void handleRemove()}>
            <Trash2 className="h-4 w-4" aria-hidden />
            Remove
          </Button>
        ) : null}
      </div>
      {error ? <p className="text-xs text-error">{error}</p> : null}
      {previewSrc ? (
        <div
          className={cn(
            'mt-3 flex items-center gap-3 rounded-lg border border-border/80 bg-warm-ivory/40 p-3',
            busy && 'opacity-60',
          )}
        >
          <img src={previewSrc} alt="" className="h-12 w-auto max-w-[160px] object-contain" />
          <span className="text-xs text-muted">Preview — save firm settings to apply in the workspace</span>
        </div>
      ) : null}
      <p className="text-[11px] leading-relaxed text-muted">
        PNG, JPEG, WebP, or SVG — max 2 MB. Upload here, then save firm settings to show it in the sidebar.
      </p>
    </div>
  )
}