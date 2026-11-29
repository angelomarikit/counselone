import { Alert } from '@/components/ui/alert'

/** Platform operator finance only — firm workspace shows no preview banners. */
export function FinanceSampleBanner({ scope = 'firm' }: { scope?: 'firm' | 'platform' }) {
  if (scope === 'firm') return null

  return (
    <Alert variant="info" className="mb-6">
      CounselOne platform subscription revenue and operator metrics — not firm client billing.
    </Alert>
  )
}