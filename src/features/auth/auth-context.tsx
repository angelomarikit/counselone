import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { isSupabaseConfigured } from '@/lib/env'
import type { Profile } from '@/types/database'

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  isLoading: boolean
  isPlatformAdmin: boolean
  isConfigured: boolean
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const isConfigured = isSupabaseConfigured()
  /** Profile loaded for this Supabase user — token refresh must not reset workspace UI. */
  const profileLoadedForUserId = useRef<string | null>(null)

  const loadProfile = useCallback(async (userId: string) => {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    if (!error) setProfile(data)
  }, [])

  const loadPlatformAdmin = useCallback(async () => {
    const { data, error } = await supabase.rpc('is_platform_admin')
    if (!error) setIsPlatformAdmin(Boolean(data))
  }, [])

  const refreshProfile = useCallback(async () => {
    if (!session?.user.id) return
    await loadProfile(session.user.id)
    await loadPlatformAdmin()
    profileLoadedForUserId.current = session.user.id
  }, [loadPlatformAdmin, loadProfile, session?.user.id])

  useEffect(() => {
    if (!isConfigured) {
      setIsLoading(false)
      return
    }

    let mounted = true

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      setSession(data.session)
      if (!data.session?.user?.id) setIsLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession)

      if (event === 'SIGNED_OUT' || !nextSession?.user?.id) {
        profileLoadedForUserId.current = null
        setProfile(null)
        setIsPlatformAdmin(false)
        setIsLoading(false)
        return
      }

      // Background token refresh: keep session fresh without remounting the app shell.
      if (event === 'TOKEN_REFRESHED' && profileLoadedForUserId.current === nextSession.user.id) {
        return
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [isConfigured])

  useEffect(() => {
    if (!isConfigured) return

    const userId = session?.user?.id

    if (!userId) {
      setProfile(null)
      setIsPlatformAdmin(false)
      setIsLoading(false)
      return
    }

    if (profileLoadedForUserId.current === userId) {
      setIsLoading(false)
      return
    }

    let cancelled = false
    setIsLoading(true)

    void Promise.all([loadProfile(userId), loadPlatformAdmin()]).finally(() => {
      if (cancelled) return
      profileLoadedForUserId.current = userId
      setIsLoading(false)
    })

    return () => {
      cancelled = true
    }
  }, [isConfigured, session?.user?.id, loadPlatformAdmin, loadProfile])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    profileLoadedForUserId.current = null
    setProfile(null)
    setIsPlatformAdmin(false)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      isLoading,
      isPlatformAdmin,
      isConfigured,
      refreshProfile,
      signOut,
    }),
    [session, profile, isLoading, isPlatformAdmin, isConfigured, refreshProfile, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}