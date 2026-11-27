import { cn } from '@/lib/utils'
import type { HTMLAttributes } from 'react'

type AlertVariant = 'info' | 'success' | 'warning' | 'error'

const styles: Record<AlertVariant, string> = {
  info: 'border-slate-teal/30 bg-slate-teal/5 text-midnight-navy',
  success: 'border-success/30 bg-success/5 text-midnight-navy',
  warning: 'border-warning/30 bg-warning/5 text-midnight-navy',
  error: 'border-error/30 bg-error/5 text-error',
}

export function Alert({
  variant = 'info',
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & { variant?: AlertVariant }) {
  return (
    <div
      role="alert"
      className={cn('rounded-md border px-4 py-3 text-sm', styles[variant], className)}
      {...props}
    />
  )
}