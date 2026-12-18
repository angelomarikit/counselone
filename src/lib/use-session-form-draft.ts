import { useEffect, useRef } from 'react'
import type { FieldValues, UseFormReturn } from 'react-hook-form'
import { clearSessionDraft, readSessionDraft, writeSessionDraft } from '@/lib/session-form-draft'

/**
 * Persists react-hook-form values to sessionStorage while `enabled` (e.g. modal open, create flow).
 * Does not run on edit flows when `enabled` is false.
 */
export function useSessionFormDraft<T extends FieldValues>(
  storageKey: string,
  form: UseFormReturn<T>,
  enabled: boolean,
) {
  const hydratedForKey = useRef<string | null>(null)

  useEffect(() => {
    if (!enabled) {
      hydratedForKey.current = null
      return
    }
    if (hydratedForKey.current === storageKey) return
    const draft = readSessionDraft<T>(storageKey)
    if (draft) form.reset(draft)
    hydratedForKey.current = storageKey
  }, [enabled, storageKey, form])

  useEffect(() => {
    if (!enabled) return
    const flush = () => writeSessionDraft(storageKey, form.getValues())
    flush()
    const sub = form.watch(() => flush())
    return () => sub.unsubscribe()
  }, [enabled, storageKey, form])
}

export function clearSessionFormDraft(storageKey: string) {
  clearSessionDraft(storageKey)
}