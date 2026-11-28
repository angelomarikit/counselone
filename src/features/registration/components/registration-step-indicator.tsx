import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export function RegistrationStepIndicator({ step }: { step: 1 | 2 }) {
  return (
  <div className="flex items-center justify-center gap-3 py-2" aria-label={`Registration step ${step} of 2`}>
    <StepCircle active={step === 1} complete={step > 1} label="1" />
    <span className={cn('h-px w-16 sm:w-24', step > 1 ? 'bg-muted-gold' : 'bg-border')} aria-hidden />
    <StepCircle active={step === 2} complete={false} label="2" />
  </div>
  )
}

function StepCircle({
  active,
  complete,
  label,
}: {
  active: boolean
  complete: boolean
  label: string
}) {
  return (
    <span
      className={cn(
        'flex h-9 w-9 items-center justify-center rounded-full border-2 text-sm font-semibold',
        complete && 'border-muted-gold bg-muted-gold text-white',
        active && !complete && 'border-muted-gold bg-muted-gold text-white',
        !active && !complete && 'border-slate-teal/35 bg-warm-ivory text-slate-teal',
      )}
    >
      {complete ? <Check className="h-4 w-4" aria-hidden /> : label}
    </span>
  )
}