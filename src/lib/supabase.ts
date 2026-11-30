import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { env } from './env'

/**
 * Client Supabase duy nhất cho toàn app (khoá công khai + RLS).
 * Type Database tự sinh từ schema (npx supabase gen types typescript --linked).
 *
 * Lưu ý: khách KHÔNG ghi trực tiếp orders / order_items / messages.
 * Mọi thao tác ghi đi qua RPC ở mục 3.
 */
export const supabase = createClient<Database>(env.supabaseUrl, env.supabaseKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    // SPA không dùng magic-link/OAuth redirect trong MVP.
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
  realtime: {
    params: { eventsPerSecond: 10 },
  },
})
