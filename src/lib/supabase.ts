import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { env } from './env'
import { authStorageKeyFromUrl, seedNativeSessionIntoWebStorage } from './adminSessionStore'

export const SUPABASE_AUTH_STORAGE_KEY = authStorageKeyFromUrl(env.supabaseUrl)

// APK quản trị: nếu dịch vụ thông báo nền đã tự làm mới phiên khi app đóng,
// ghi token mới hơn vào localStorage trước khi tạo client để auth-js không thử
// refresh bằng token cũ đã bị xoay vòng (gây đăng xuất oan khi mở app/bản mới).
seedNativeSessionIntoWebStorage(SUPABASE_AUTH_STORAGE_KEY)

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
