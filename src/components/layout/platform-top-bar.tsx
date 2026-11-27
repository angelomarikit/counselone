import { LayoutGrid, LogOut, Menu } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/auth-context'
import { getInitials } from '@/lib/utils'

export function PlatformTopBar({
  title,
  subtitle,
  onMenuClick,
}: {
  title: string
  subtitle?: string
  onMenuClick: () => void
}) {
  const { profile, signOut } = useAuth()

  return (
    <header className="glass-bar sticky top-0 z-20 border-b border-border/70 bg-surface/95 backdrop-blur-sm">
      <div className="flex h-[4.25rem] items-center gap-3 px-4 lg:px-8">
        <button
          type="button"
          className="rounded-md p-2 text-midnight-navy hover:bg-warm-ivory lg:hidden"
          onClick={onMenuClick}
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-teal">Platform</p>
          <h1 className="truncate text-lg font-semibold text-midnight-navy">{title}</h1>
          {subtitle ? <p className="hidden truncate text-xs text-muted sm:block">{subtitle}</p> : null}
        </div>

        <div className="ml-auto flex items-center gap-2">
          <Link
            to="/app"
            className="hidden items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-midnight-navy hover:bg-warm-ivory sm:inline-flex"
          >
            <LayoutGrid className="h-4 w-4" />
            Workspaces
          </Link>
          <div
            className="hidden h-9 w-9 items-center justify-center rounded-full bg-midnight-navy text-xs font-semibold text-white sm:flex"
            title={profile?.email ?? ''}
          >
            {getInitials(profile?.full_name ?? profile?.email ?? 'A')}
          </div>
          <Button variant="ghost" size="sm" onClick={() => void signOut()}>
            <LogOut className="h-4 w-4" />
            <span className="hidden md:inline">Sign out</span>
          </Button>
        </div>
      </div>
    </header>
  )
}