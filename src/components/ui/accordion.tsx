import { useId, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export type AccordionItem = {
  id: string
  title: string
  subtitle?: string
  badge?: string
  children: ReactNode
}

export function Accordion({
  items,
  defaultOpenId,
  className,
}: {
  items: AccordionItem[]
  defaultOpenId?: string
  className?: string
}) {
  const baseId = useId()
  const [openId, setOpenId] = useState<string | null>(defaultOpenId ?? null)

  return (
    <div className={cn('divide-y divide-border rounded-xl border border-border bg-surface', className)}>
      {items.map((item) => {
        const open = openId === item.id
        const panelId = `${baseId}-${item.id}-panel`
        const buttonId = `${baseId}-${item.id}-trigger`
        return (
          <section key={item.id}>
            <h3>
              <button
                id={buttonId}
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                className="flex w-full items-start gap-3 px-4 py-3.5 text-left hover:bg-warm-ivory/40"
                onClick={() => setOpenId(open ? null : item.id)}
              >
                <ChevronDown
                  className={cn('mt-0.5 h-4 w-4 shrink-0 text-muted transition-transform', open && 'rotate-180')}
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-midnight-navy">{item.title}</span>
                    {item.badge ? (
                      <span className="rounded-full bg-warm-ivory px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                        {item.badge}
                      </span>
                    ) : null}
                  </span>
                  {item.subtitle ? <span className="mt-0.5 block text-xs text-muted">{item.subtitle}</span> : null}
                </span>
              </button>
            </h3>
            {open ? (
              <div id={panelId} role="region" aria-labelledby={buttonId} className="border-t border-border px-4 py-4">
                {item.children}
              </div>
            ) : null}
          </section>
        )
      })}
    </div>
  )
}