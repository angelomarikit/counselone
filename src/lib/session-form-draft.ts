/** Tab-scoped draft storage for in-progress forms (cleared when the browser tab closes). */

const PREFIX = 'counselone:draft:'

export function readSessionDraft<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(PREFIX + key)
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export function writeSessionDraft(key: string, value: unknown): void {
  try {
    sessionStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    /* quota or private mode */
  }
}

export function clearSessionDraft(key: string): void {
  try {
    sessionStorage.removeItem(PREFIX + key)
  } catch {
    /* ignore */
  }
}