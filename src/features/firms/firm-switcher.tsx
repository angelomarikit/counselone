import type { ReactNode } from 'react'
import { Building2, ChevronsUpDown } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { useUserFirms } from '@/features/firms/use-firm-context'
import { Skeleton } from '@/components/ui/skeleton'

export function FirmSwitcher() {
  const { firmId } = useParams<{ firmId: string }>()
  const navigate = useNavigate()
  const { data, isLoading } = useUserFirms()

  if (isLoading) return <Skeleton className="h-9 w-44" />

  const current = data?.find((item) => item.firm.id === firmId)

  if (!data?.length) {
    return (
      <SwitcherButton disabled>
        <Building2 className="h-4 w-4 text-muted" />
        <span className="text-sm text-muted">No workspace</span>
      </SwitcherButton>
    )
  }

  return (
    <details className="relative">
      <summary className="list-none">
        <SwitcherButton>
          <Building2 className="h-4 w-4 text-slate-teal" />
          <span className="max-w-[180px] truncate text-sm font-medium">
            {current?.firm.name ?? 'Select firm'}
          </span>
          <ChevronsUpDown className="h-4 w-4 text-muted" />
        </SwitcherButton>
      </summary>
      <div className="absolute left-0 z-30 mt-2 w-72 rounded-xl border border-border/80 bg-surface p-1.5 shadow-(--shadow-elevated)">
        {data.map(({ firm }) => (
          <button
            key={firm.id}
            type="button"
            className="flex w-full rounded-md px-3 py-2 text-left text-sm hover:bg-warm-ivory"
            onClick={() => navigate(`/app/${firm.id}/overview`)}
          >
            <div className="font-medium text-midnight-navy">{firm.name}</div>
            <div className="text-xs text-muted">{firm.slug}</div>
          </button>
        ))}
      </div>
    </details>
  )
}

function SwitcherButton({
  children,
  disabled,
}: {
  children: ReactNode
  disabled?: boolean
}) {
  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full border border-border/80 bg-surface px-3 py-2 shadow-sm ${disabled ? 'opacity-70' : 'cursor-pointer hover:bg-warm-ivory/80'}`}
    >
      {children}
    </div>
  )
}