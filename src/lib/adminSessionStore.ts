import { getAdminNativeSession } from './adminApp'

/**
 * Đồng bộ phiên đăng nhập giữa APK quản trị (SharedPreferences của dịch vụ
 * thông báo nền) và kho localStorage mà Supabase JS dùng. Native tự làm mới
 * token khi app đóng và xoay vòng refresh token; nếu web khởi động lại bằng
 * refresh token cũ trong localStorage thì sẽ bị đăng xuất oan.
 */

export type NativeSessionTokens = {
  accessToken: string
  refreshToken: string
  expiresAt: number
}

export type StoredWebSession = {
  access_token?: unknown
  refresh_token?: unknown
  expires_at?: unknown
  user?: { id?: unknown } | null
}

/** Khoá localStorage mặc định của Supabase JS: `sb-<projectRef>-auth-token`. */
export function authStorageKeyFromUrl(supabaseUrl: string): string {
  let host = supabaseUrl
  try {
    host = new URL(supabaseUrl).hostname
  } catch {
    // Giữ nguyên chuỗi URL nếu không phân tích được.
  }
  return `sb-${host.split('.')[0]}-auth-token`
}

export function decodeJwtSubject(token: string | null | undefined): string {
  if (!token) return ''
  const part = token.split('.')[1]
  if (!part) return ''
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
    const payload = JSON.parse(atob(padded)) as { sub?: unknown }
    return typeof payload.sub === 'string' ? payload.sub : ''
  } catch {
    return ''
  }
}

export function parseStoredWebSession(raw: string | null | undefined): StoredWebSession | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as StoredWebSession) : null
  } catch {
    return null
  }
}

export function readStoredWebSession(storageKey: string): StoredWebSession | null {
  if (typeof localStorage === 'undefined') return null
  try {
    return parseStoredWebSession(localStorage.getItem(storageKey))
  } catch {
    return null
  }
}

function sessionAccount(session: StoredWebSession): string {
  const userId = session.user?.id
  if (typeof userId === 'string' && userId) return userId
  return decodeJwtSubject(typeof session.access_token === 'string' ? session.access_token : '')
}

/**
 * Có nên lấy phiên native thay cho phiên web đang lưu? Chỉ khi cùng tài khoản
 * và native mới hơn (hoặc web chưa có phiên hợp lệ). Phiên web mới hơn thì giữ
 * nguyên để web tự làm mới rồi đồng bộ ngược lại native.
 */
export function shouldAdoptNativeSession(
  native: NativeSessionTokens,
  web: StoredWebSession | null,
  nowSec: number,
): boolean {
  if (!native.accessToken) return false
  if (!native.refreshToken && native.expiresAt <= nowSec) return false
  const nativeSub = decodeJwtSubject(native.accessToken)
  const webSub = web ? sessionAccount(web) : ''
  if (nativeSub && webSub && nativeSub !== webSub) return false

  const webAccess = typeof web?.access_token === 'string' ? web.access_token : ''
  const webExpires = Number(web?.expires_at)
  const webValid = Boolean(webAccess) && Number.isFinite(webExpires) && webExpires > 0
  if (!webValid) return true
  if (native.expiresAt > webExpires) return true
  const webRefresh = typeof web?.refresh_token === 'string' ? web.refresh_token : ''
  return Boolean(
    native.refreshToken &&
      webRefresh &&
      native.refreshToken !== webRefresh &&
      native.expiresAt >= webExpires,
  )
}

/** Thay token trong bản ghi phiên web đã lưu bằng token native, giữ nguyên `user`. */
export function mergeNativeTokensIntoWebSession(
  raw: string | null,
  native: NativeSessionTokens,
): string | null {
  const web = parseStoredWebSession(raw)
  if (!web) return null
  const nativeSub = decodeJwtSubject(native.accessToken)
  const webSub = sessionAccount(web)
  if (nativeSub && webSub && nativeSub !== webSub) return null
  const refreshToken =
    native.refreshToken ||
    (typeof web.refresh_token === 'string' ? web.refresh_token : '')
  if (!refreshToken) return null
  return JSON.stringify({
    ...web,
    access_token: native.accessToken,
    refresh_token: refreshToken,
    expires_at: native.expiresAt,
  })
}

/**
 * Ghi token native mới hơn vào localStorage trước khi tạo Supabase client, để
 * bước tự khôi phục phiên của auth-js dùng đúng refresh token hiện hành.
 * Không tự tạo phiên mới khi localStorage trống (thiếu `user`); trường hợp đó
 * `restoreAdminNativeSession()` sẽ gọi `setSession` sau khi app tải xong.
 */
export function seedNativeSessionIntoWebStorage(
  storageKey: string,
  nowSec: number = Math.floor(Date.now() / 1000),
): boolean {
  if (typeof localStorage === 'undefined') return false
  const native = getAdminNativeSession()
  if (!native) return false
  try {
    const raw = localStorage.getItem(storageKey)
    const web = parseStoredWebSession(raw)
    if (!shouldAdoptNativeSession(native, web, nowSec)) return false
    if (!web) return false
    const merged = mergeNativeTokensIntoWebSession(raw, native)
    if (!merged) return false
    localStorage.setItem(storageKey, merged)
    return true
  } catch {
    return false
  }
}
