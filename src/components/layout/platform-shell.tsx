import { LayoutGrid, LogOut } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/auth-context'
import { cn } from '@/lib/utils'

const navItems = [
  { to: '/platform', label: 'Dashboard', end: true },
  { to: '/platform/firms', label: 'Firms', end: false },
  { to: '/platform/provision', label: 'Provision', end: false },
] as const

function heroForPath(pathname: string): { title: string; description: string } {
  if (pathname.startsWith('/platform/firms/') && pathname !== '/platform/firms') {
    return {
      title: 'Firm detail',
      description: 'View members, subscription settings, and invitations without accessing matter content.',
    }
  }
  if (pathname.startsWith('/platform/firms')) {
    return {
      title: 'Firm directory',
      description: 'Search and open tenant workspaces — subscription metadata and team counts only.',
    }
  }
  if (pathname.startsWith('/platform/provision')) {
    return {
      title: 'Firm provisioning',
      description: 'Create isolated firm workspaces and issue managing-partner invitations.',
    }
  }
  return {
    title: 'Platform operations',
    description: 'CounselOne SaaS operator console — provision firms and manage subscription profiles.',
  }
}

export function PlatformShell() {
  const { profile, signOut } = useAuth()
  const { pathname } = useLocation()
  const hero = heroForPath(pathname)

  return (
    <div className="min-h-screen bg-warm-ivory">
      <header className="border-b border-border bg-surface">
        <div className="flex h-14 w-full items-center justify-between gap-4 px-4 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/platform" className="flex shrink-0 items-center gap-2">
              <span className="font-display text-lg font-semibold text-midnight-navy">
                Counsel<span className="text-muted-gold">One</span>
              </span>
            </Link>
            <Badge className="border-slate-teal/25 bg-slate-teal/10 text-[10px] font-semibold tracking-wide text-slate-teal uppercase">
              Platform
            </Badge>
          </div>
          <div className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                    isActive ? 'bg-midnight-navy text-white' : 'text-midnight-navy hover:bg-warm-ivory',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/app"
              className="inline-flex h-8 items-center justify-center gap-2 rounded-md border border-transparent px-3 text-xs font-medium text-midnight-navy hover:bg-warm-ivory"
            >
              <LayoutGrid className="h-4 w-4" />
              <span className="hidden sm:inline">Workspaces</span>
            </Link>
            <div className="hidden h-6 w-px bg-border sm:block" aria-hidden />
            <span className="hidden max-w-[180px] truncate text-sm text-muted md:inline">
              {profile?.full_name ?? profile?.email}
            </span>
            <Button variant="ghost" size="sm" onClick={() => void signOut()}>
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>
        <div className="flex gap-2 border-t border-border px-4 py-2 md:hidden">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium',
                  isActive ? 'bg-midnight-navy text-white' : 'text-midnight-navy hover:bg-warm-ivory',
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </div>
      </header>

      <div className="border-b border-border bg-midnight-navy">
        <div className="w-full px-4 py-8 lg:px-8 lg:py-10">
          <p className="text-xs font-medium tracking-[0.2em] text-muted-gold uppercase">Platform operations</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">{hero.title}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/65">{hero.description}</p>
        </div>
      </div>

      <main className="w-full min-w-0 px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
        <Outlet />
      </main>
    </div>
  )
}