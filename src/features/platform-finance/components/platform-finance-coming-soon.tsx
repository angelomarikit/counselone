import { Alert } from '@/components/ui/alert'

export function PlatformFinanceComingSoon({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <Alert variant="info" className="max-w-2xl">
      <p className="font-medium text-midnight-navy">{title}</p>
      <p className="mt-1 text-sm text-muted">{description}</p>
    </Alert>
  )
}