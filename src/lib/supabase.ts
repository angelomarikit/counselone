import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { getSupabaseConfig } from '@/lib/env'

const { url, anonKey } = getSupabaseConfig()

export const supabase = createClient<Database>(
  url || 'https://placeholder.supabase.co',
  anonKey || 'placeholder',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
)