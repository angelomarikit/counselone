import { Navigate } from 'react-router-dom'

/** Legacy route — subscription manual payments live under Payment Verification. */
export function PlatformFinancePaymentsPage() {
  return <Navigate to="../payment-verification" replace />
}