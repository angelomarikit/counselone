import { Bell, LogOut, Menu, Plus, User } from 'lucide-react'
import { GlobalSearch } from '@/components/layout/global-search'
import { useNavigate, useParams } from 'react-router-dom'
import { Breadcrumbs, type BreadcrumbItem } from '@/components/layout/breadcrumbs'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/auth-context'
import { FirmSwitcher } from '@/features/firms/firm-switcher'
import { useFirm } from '@/features/firms/firm-provider'
import { getInitials } from '@/lib/utils'

export function TopBar({
  breadcrumbs,
  onMenuClick,
}: {
  breadcrumbs: BreadcrumbItem[]
  onMenuClick: () => void
}) {
  const { profile, signOut } = useAuth()
  const { firm } = useFirm()
  const { firmId } = useParams<{ firmId: string }>()
  const navigate = useNavigate()

  return (
    <header className="glass-bar sticky top-0 z-20 border-b border-border/70">
      <div className="flex h-[4.25rem] items-center gap-3 px-4 lg:px-8">
        <button
          type="button"
          className="rounded-md p-2 text-midnight-navy hover:bg-warm-ivory lg:hidden"
          onClick={onMenuClick}
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>

        <FirmSwitcher />

        <div className="hidden min-w-0 flex-1 lg:block">
          <Breadcrumbs items={breadcrumbs} />
        </div>

        <div className="ml-auto flex min-w-0 items-center gap-2 md:gap-3">
          {firmId ? (
            <GlobalSearch
              firmId={firmId}
              className="hidden w-64 min-w-[16rem] sm:block md:w-80 lg:w-[22rem] xl:w-[26rem]"
            />
          ) : null}

          <div className="flex shrink-0 items-center gap-2">
          <Button variant="ghost" size="sm" disabled title="Quick create available in later phases">
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Create</span>
          </Button>

          <button
            type="button"
            className="rounded-md p-2 text-muted hover:bg-warm-ivory"
            aria-label="Notifications"
            disabled
            title="Notifications — Phase 5+"
          >
            <Bell className="h-4 w-4" />
          </button>

          <ProfileMenu
            firmName={firm?.name}
            fullName={profile?.full_name ?? profile?.email}
            email={profile?.email}
            initials={getInitials(profile?.full_name, profile?.email)}
            onProfile={() => {
              if (firmId) navigate(`/app/${firmId}/settings/profile`)
            }}
            onSignOut={() => void signOut()}
          />
          </div>
        </div>
      </div>
    </header>
  )
}

function ProfileMenu({
  firmName,
  fullName,
  email,
  initials,
  onProfile,
  onSignOut,
}: {
  firmName?: string
  fullName?: string | null
  email?: string
  initials: string
  onProfile: () => void
  onSignOut: () => void
}) {
  return (
    <details className="relative">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-full border border-border/80 bg-surface py-1 pl-1 pr-3 shadow-sm transition-colors hover:bg-warm-ivory/80">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-midnight-navy text-[11px] font-semibold tracking-wide text-white ring-2 ring-muted-gold/30">
          {initials}
        </span>
        <span className="hidden max-w-[140px] truncate text-sm font-medium sm:inline">{fullName ?? email}</span>
      </summary>
      <div className="absolute right-0 mt-2 w-60 rounded-xl border border-border/80 bg-surface p-2 shadow-(--shadow-elevated)">
        <div className="border-b border-border px-2 pb-2 text-xs text-muted">
          <div className="font-medium text-midnight-navy">{fullName ?? 'Account'}</div>
          <div>{email}</div>
          {firmName ? <div className="mt-1">Workspace: {firmName}</div> : null}
        </div>
        <button
          type="button"
          className="mt-2 flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-warm-ivory"
          onClick={onProfile}
        >
          <User className="h-4 w-4" /> Profile settings
        </button>
        <button
          type="button"
          className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm text-error hover:bg-error/5"
          onClick={onSignOut}
        >
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </div>
    </details>
  )
}