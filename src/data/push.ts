// FR-20: Web Push client — bật/tắt thông báo đẩy.
//
// Sử dụng VAPID public key từ env (VITE_VAPID_PUBLIC_KEY) hoặc lấy từ send-push.
// Subscription lưu vào DB qua RPC upsert_push_subscription /
// upsert_admin_push_subscription / upsert_guest_push_subscription. Mỗi endpoint
// chỉ thuộc một vai trò.

import { supabase } from '@/lib/supabase'
import { getGuestToken } from './customerActivity'

export type PushRole = 'customer' | 'admin' | 'guest'
export type PushResult = { ok: boolean; error?: string }

/** Chuyển base64url → Uint8Array (cho applicationServerKey). */
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const arr = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i)
  return arr
}

function keyToBase64(key: ArrayBuffer | null): string | null {
  if (!key) return null
  return btoa(String.fromCharCode(...new Uint8Array(key)))
}

/** Trình duyệt có hỗ trợ Web Push không. */
export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

/** Trạng thái quyền thông báo hiện tại. */
export function getPushPermission(): NotificationPermission {
  if (!isPushSupported()) return 'denied'
  return Notification.permission
}

/** Kiểm tra đã subscribe chưa (trên trình duyệt). */
export async function isPushSubscribed(): Promise<boolean> {
  if (!isPushSupported()) return false
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    return sub !== null
  } catch {
    return false
  }
}

let cachedVapidKey: string | null = null
let vapidKeyPromise: Promise<string | null> | null = null

/** Lấy VAPID public key: ưu tiên Edge Function (khớp private key đang chạy), fallback env. */
async function getVapidPublicKey(): Promise<string | null> {
  if (cachedVapidKey) return cachedVapidKey
  if (vapidKeyPromise) return vapidKeyPromise

  vapidKeyPromise = (async () => {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
    if (supabaseUrl) {
      try {
        // Không gửi header Content-Type trên GET: header đó khiến trình duyệt
        // gửi CORS preflight OPTIONS, mà send-push chưa cho phép header nên
        // preflight fail và client không lấy được VAPID key.
        const response = await fetch(`${supabaseUrl.replace(/\/+$/, '')}/functions/v1/send-push`, {
          method: 'GET',
        })
        if (response.ok) {
          const data = (await response.json()) as { vapidPublicKey?: string | null }
          const fromServer = data?.vapidPublicKey?.trim()
          if (fromServer) return fromServer
        }
      } catch {
        // Rơi xuống env bên dưới.
      }
    }
    const fromEnv = import.meta.env.VITE_VAPID_PUBLIC_KEY
    return fromEnv && fromEnv.trim() ? fromEnv.trim() : null
  })()

  const key = await vapidKeyPromise
  vapidKeyPromise = null
  if (key) cachedVapidKey = key
  return key
}

/** Bắt đầu tải VAPID key sớm (gọi khi layout mount) để lúc bấm nút không mất cử chỉ người dùng. */
export function prefetchVapidPublicKey(): void {
  void getVapidPublicKey()
}

function sameKey(sub: PushSubscription, desired: Uint8Array): boolean {
  const current = sub.options.applicationServerKey
  if (!current) return false
  const bytes = new Uint8Array(current)
  if (bytes.length !== desired.length) return false
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] !== desired[i]) return false
  }
  return true
}

function requestPermission(prompt: boolean): Promise<boolean> {
  if (Notification.permission === 'granted') return Promise.resolve(true)
  if (Notification.permission !== 'default' || !prompt) return Promise.resolve(false)
  // Gọi requestPermission() ngay trong cử chỉ người dùng, trước mọi await khác
  // (Safari/iOS sẽ từ chối nếu đã qua một lượt chờ mạng).
  try {
    return Notification.requestPermission().then((permission) => permission === 'granted')
  } catch {
    return Promise.resolve(false)
  }
}

/**
 * Lấy (hoặc tạo) subscription và lưu vào bảng đúng vai trò.
 * `prompt`: true khi người dùng vừa bấm nút (được gọi requestPermission);
 * false khi quyền đã cấp sẵn (đồng bộ lại subscription không hiện popup).
 */
async function saveSubscription(role: PushRole, prompt: boolean): Promise<PushResult> {
  if (!isPushSupported()) return { ok: false, error: 'NOT_SUPPORTED' }

  // Gọi requestPermission() ngay trong cử chỉ người dùng (đồng thời tải VAPID
  // key) để Safari/iOS không mất user activation trước khi subscribe.
  const permissionPromise = requestPermission(prompt)
  const keyPromise = getVapidPublicKey()
  const [granted, vapidKey] = await Promise.all([permissionPromise, keyPromise])
  if (!granted) return { ok: false, error: 'PERMISSION_DENIED' }
  if (!vapidKey) return { ok: false, error: 'VAPID_KEY_MISSING' }

  try {
    const keyBytes = urlBase64ToUint8Array(vapidKey)
    const reg = await navigator.serviceWorker.ready
    let sub = await reg.pushManager.getSubscription()
    // Nếu khoá VAPID đã đổi thì subscription cũ sẽ không nhận được push → tạo lại.
    if (sub && !sameKey(sub, keyBytes)) {
      await sub.unsubscribe().catch(() => {})
      sub = null
    }
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes as BufferSource,
      })
    }

    const p256dh = keyToBase64(sub.getKey('p256dh'))
    const auth = keyToBase64(sub.getKey('auth'))
    if (!p256dh || !auth) return { ok: false, error: 'SUBSCRIBE_FAILED' }

    const { error } =
      role === 'admin'
        ? await supabase.rpc('upsert_admin_push_subscription', {
            p_endpoint: sub.endpoint,
            p_p256dh: p256dh,
            p_auth: auth,
            p_user_agent: navigator.userAgent,
          })
        : role === 'guest'
          ? await supabase.rpc('upsert_guest_push_subscription', {
              p_guest_token: getGuestToken(),
              p_endpoint: sub.endpoint,
              p_p256dh: p256dh,
              p_auth: auth,
              p_user_agent: navigator.userAgent,
            })
          : await supabase.rpc('upsert_push_subscription', {
              p_endpoint: sub.endpoint,
              p_p256dh: p256dh,
              p_auth: auth,
              p_user_agent: navigator.userAgent,
            })
    if (error) return { ok: false, error: error.message }

    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'SUBSCRIBE_FAILED' }
  }
}

const inFlightSync: Partial<Record<PushRole, Promise<PushResult>>> = {}

/**
 * Gộp các lần subscribe/ensure đang chạy cho cùng vai trò để tránh gọi
 * pushManager.subscribe / RPC trùng khi vừa bấm nút vừa có sự kiện focus.
 */
function syncSubscription(role: PushRole, prompt: boolean): Promise<PushResult> {
  const existing = inFlightSync[role]
  if (existing) return existing
  const job = saveSubscription(role, prompt).finally(() => {
    if (inFlightSync[role] === job) delete inFlightSync[role]
  })
  inFlightSync[role] = job
  return job
}

/** Bật thông báo đẩy cho khách: xin quyền (nếu cần) → subscribe → lưu DB. */
export async function subscribePush(): Promise<PushResult> {
  return syncSubscription('customer', true)
}

/** Đồng bộ subscription khách khi quyền đã được cấp (không hiện popup). */
export async function ensurePushSubscription(): Promise<PushResult> {
  if (!isPushSupported() || Notification.permission !== 'granted') {
    return { ok: false, error: 'PERMISSION_NOT_GRANTED' }
  }
  return syncSubscription('customer', false)
}

/** Tắt thông báo đẩy khách: xoá DB → huỷ subscription trình duyệt. */
export async function unsubscribePush(): Promise<PushResult> {
  if (!isPushSupported()) return { ok: false, error: 'NOT_SUPPORTED' }
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (sub) {
      await supabase.rpc('delete_push_subscription', { p_endpoint: sub.endpoint })
      await sub.unsubscribe()
    }
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'UNSUBSCRIBE_FAILED' }
  }
}

/** Dọn push khách khi đăng xuất (gọi trước signOut để RPC còn quyền). */
export async function cleanupCustomerPush(): Promise<void> {
  if (!isPushSupported()) return
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (!sub) return
    await supabase.rpc('delete_push_subscription', { p_endpoint: sub.endpoint })
  } catch {
    // Bỏ qua lỗi mạng; upsert lần sau sẽ ghi đè chủ sở hữu endpoint.
  }
}

// ---------------- Guest push (BR-57, D-52) ----------------

/** Bật thông báo đẩy cho khách vãng lai (không cần đăng nhập). */
export async function subscribeGuestPush(): Promise<PushResult> {
  return syncSubscription('guest', true)
}

/** Đồng bộ subscription vãng lai khi quyền đã được cấp (không hiện popup). */
export async function ensureGuestPushSubscription(): Promise<PushResult> {
  if (!isPushSupported() || Notification.permission !== 'granted') {
    return { ok: false, error: 'PERMISSION_NOT_GRANTED' }
  }
  return syncSubscription('guest', false)
}

/** Tắt thông báo đẩy vãng lai: xoá DB theo guest_token → huỷ subscription trình duyệt. */
export async function unsubscribeGuestPush(): Promise<PushResult> {
  if (!isPushSupported()) return { ok: false, error: 'NOT_SUPPORTED' }
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (sub) {
      await supabase.rpc('delete_guest_push_subscription', {
        p_guest_token: getGuestToken(),
        p_endpoint: sub.endpoint,
      })
      await sub.unsubscribe()
    }
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'UNSUBSCRIBE_FAILED' }
  }
}

// ---------------- Admin push ----------------

/** Kiểm tra admin đã subscribe push chưa. */
export async function isAdminPushSubscribed(): Promise<boolean> {
  if (!isPushSupported()) return false
  try {
    const { data, error } = await supabase.rpc('is_admin_push_subscribed')
    if (error) return false
    return Boolean(data)
  } catch {
    return false
  }
}

/** Bật thông báo đẩy cho admin. */
export async function subscribeAdminPush(): Promise<PushResult> {
  return syncSubscription('admin', true)
}

/** Đồng bộ subscription admin khi quyền đã được cấp (không hiện popup). */
export async function ensureAdminPushSubscription(): Promise<PushResult> {
  if (!isPushSupported() || Notification.permission !== 'granted') {
    return { ok: false, error: 'PERMISSION_NOT_GRANTED' }
  }
  return syncSubscription('admin', false)
}

/** Tắt thông báo đẩy cho admin. */
export async function unsubscribeAdminPush(): Promise<PushResult> {
  if (!isPushSupported()) return { ok: false, error: 'NOT_SUPPORTED' }
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (sub) {
      await supabase.rpc('delete_admin_push_subscription', { p_endpoint: sub.endpoint })
      await sub.unsubscribe()
    }
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'UNSUBSCRIBE_FAILED' }
  }
}

/** Dọn push admin khi đăng xuất (gọi trước signOutAdmin để RPC còn quyền). */
export async function cleanupAdminPush(): Promise<void> {
  if (!isPushSupported()) return
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (!sub) return
    await supabase.rpc('delete_admin_push_subscription', { p_endpoint: sub.endpoint })
  } catch {
    // Bỏ qua lỗi mạng.
  }
}
