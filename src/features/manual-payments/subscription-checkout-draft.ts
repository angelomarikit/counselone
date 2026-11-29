import type { PricingSelection } from '@/lib/marketing-pricing'

const DRAFT_KEY_PREFIX = 'counselone-subscription-checkout-draft-v1:'

export type StoredProofFile = {
  name: string
  type: string
  dataUrl: string
}

export type SubscriptionCheckoutDraft = {
  selection: PricingSelection
  methodId: string
  sender: string
  txnRef: string
  paidAt: string
  remarks: string
  step: number
  proof?: StoredProofFile | null
}

function key(firmId: string) {
  return `${DRAFT_KEY_PREFIX}${firmId}`
}

export function loadSubscriptionCheckoutDraft(firmId: string): SubscriptionCheckoutDraft | null {
  try {
    const raw = sessionStorage.getItem(key(firmId))
    if (!raw) return null
    return JSON.parse(raw) as SubscriptionCheckoutDraft
  } catch {
    return null
  }
}

export function saveSubscriptionCheckoutDraft(firmId: string, draft: SubscriptionCheckoutDraft) {
  try {
    sessionStorage.setItem(key(firmId), JSON.stringify(draft))
  } catch {
    /* quota or private mode */
  }
}

export function clearSubscriptionCheckoutDraft(firmId: string) {
  sessionStorage.removeItem(key(firmId))
}

const MAX_PROOF_BYTES = 4 * 1024 * 1024

export async function proofFileToStored(file: File): Promise<StoredProofFile | null> {
  if (file.size > MAX_PROOF_BYTES) return null
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => {
      resolve({ name: file.name, type: file.type || 'application/octet-stream', dataUrl: String(reader.result) })
    }
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(file)
  })
}

export function storedProofToFile(stored: StoredProofFile): File {
  const [header, base64] = stored.dataUrl.split(',')
  const mime = header?.match(/:(.*?);/)?.[1] ?? stored.type
  const binary = atob(base64 ?? '')
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new File([bytes], stored.name, { type: mime })
}