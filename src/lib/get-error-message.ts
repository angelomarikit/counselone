/** Extract a user-visible message from Supabase / fetch / unknown throws. */
export function getErrorMessage(err: unknown): string {
  if (err == null) return 'Request failed'
  if (typeof err === 'string') return err.trim() || 'Request failed'
  if (err instanceof Error) {
    const base = err.message?.trim()
    if (base) return base
  }
  if (typeof err === 'object') {
    const o = err as Record<string, unknown>
    const parts = [o.message, o.error, o.error_description, o.details, o.hint]
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .map((x) => x.trim())
    if (parts.length) return parts.join(' — ')
    if (typeof o.code === 'string' && o.code.trim()) return o.code
  }
  return 'Request failed'
}