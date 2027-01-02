import { SUPABASE_AUTH_STORAGE_KEY, supabase } from '@/lib/supabase'
import { env } from '@/lib/env'
import {
  clearAdminNativeSession,
  getAdminNativeBridge,
  getAdminNativeSession,
  sendAdminNativeSession,
} from '@/lib/adminApp'
import { readStoredWebSession, shouldAdoptNativeSession } from '@/lib/adminSessionStore'

export type CurrentAdmin = {
  userId: string
  displayName: string | null
}

/** Thông báo chung: không lộ lý do (sai mật khẩu hay không phải admin). */
const AUTH_ERROR = 'Email hoặc mật khẩu không đúng. Vui lòng kiểm tra lại.'

/**
 * Khôi phục phiên mới hơn đang được dịch vụ thông báo native lưu (native tự làm
 * mới khi app đóng). Chỉ chạy khi có cầu nối Android; web thường bỏ qua.
 */
export async function restoreAdminNativeSession(): Promise<boolean> {
  const native = getAdminNativeSession()
  if (!native) return false
  // So sánh với phiên web đang lưu trong localStorage, không gọi getSession()
  // ở đây vì nếu phiên web đã hết hạn, auth-js sẽ thử refresh bằng refresh
  // token cũ (native đã xoay vòng) rồi xoá phiên (đăng xuất oan).
  const web = readStoredWebSession(SUPABASE_AUTH_STORAGE_KEY)
  const nowSec = Math.floor(Date.now() / 1000)
  if (!shouldAdoptNativeSession(native, web, nowSec)) return false
  const webRefresh = typeof web?.refresh_token === 'string' ? web.refresh_token : ''
  const refreshToken = native.refreshToken || webRefresh
  if (!refreshToken) return false
  try {
    // setSession tự refresh bằng refresh token native hiện hành nếu access
    // token native đã hết hạn.
    const { error } = await supabase.auth.setSession({
      access_token: native.accessToken,
      refresh_token: refreshToken,
    })
    return !error
  } catch {
    return false
  }
}

/** Gửi phiên đăng nhập web hiện tại sang dịch vụ thông báo nền của APK. */
export async function syncAdminSessionToNative(): Promise<boolean> {
  const bridge = getAdminNativeBridge()
  if (!bridge || typeof bridge.setSession !== 'function') return false
  try {
    const { data, error } = await supabase.auth.getSession()
    const session = data.session
    if (error || !session?.access_token) return false
    return sendAdminNativeSession(
      env.supabaseUrl,
      env.supabaseKey,
      session.access_token,
      session.refresh_token ?? '',
      session.expires_at ?? 0,
    )
  } catch {
    return false
  }
}

/**
 * Trả về admin đang đăng nhập, hoặc null nếu chưa đăng nhập / không có trong `admins`.
 * Bảng `admins` chỉ đọc được khi `is_admin()` đúng, nên người ngoài nhận null.
 */
export async function getCurrentAdmin(): Promise<CurrentAdmin | null> {
  await restoreAdminNativeSession()
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(error.message)
  const user = data.session?.user
  if (!user) return null

  const { data: row, error: adminError } = await supabase
    .from('admins')
    .select('auth_user_id, display_name')
    .eq('auth_user_id', user.id)
    .maybeSingle()
  if (adminError) throw new Error(adminError.message)
  if (!row) return null

  return { userId: row.auth_user_id, displayName: row.display_name }
}

/** Đăng nhập bằng email + mật khẩu; từ chối nếu tài khoản không có trong `admins`. */
export async function signInAdmin(email: string, password: string): Promise<CurrentAdmin> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error || !data.user) throw new Error(AUTH_ERROR)

  const { data: row, error: adminError } = await supabase
    .from('admins')
    .select('auth_user_id, display_name')
    .eq('auth_user_id', data.user.id)
    .maybeSingle()

  if (adminError) throw new Error('Lỗi kiểm tra quyền. Vui lòng thử lại.')
  if (!row) {
    await supabase.auth.signOut()
    throw new Error('Tài khoản này không có quyền quản trị.')
  }

  await syncAdminSessionToNative()
  return { userId: row.auth_user_id, displayName: row.display_name }
}

export async function signOutAdmin(): Promise<void> {
  const { cleanupAdminPush } = await import('./push')
  await cleanupAdminPush()
  try {
    const { error } = await supabase.auth.signOut()
    if (error) throw new Error(error.message)
  } finally {
    clearAdminNativeSession()
  }
}
