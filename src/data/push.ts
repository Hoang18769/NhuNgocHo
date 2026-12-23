// FR-20: Web Push client — bật/tắt thông báo đẩy.
//
// Sử dụng VAPID public key từ env (VITE_VAPID_PUBLIC_KEY) hoặc lấy từ send-push.
// Subscription lưu vào DB qua RPC upsert_push_subscription /
// upsert_admin_push_subscription. Mỗi endpoint chỉ thuộc một vai trò.

import { supabase } from '@/lib/supabase'

export type PushRole = 'customer' | 'admin'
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

/** Lấy VAPID public key: ưu tiên env build-time, nếu trống thì fetch từ Edge Function. */
async function getVapidPublicKey(): Promise<string | null> {
  const fromEnv = import.meta.env.VITE_VAPID_PUBLIC_KEY
  if (fromEnv && fromEnv.trim()) return fromEnv.trim()

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
  if (!supabaseUrl) return null
  try {
    const response = await fetch(`${supabaseUrl.replace(/\/+$/, '')}/functions/v1/send-push`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    })
    if (!response.ok) return null
    const data = (await response.json()) as { vapidPublicKey?: string | null }
    return data?.vapidPublicKey?.trim() || null
  } catch {
    return null
  }
}

/**
 * Lấy (hoặc tạo) subscription và lưu vào bảng đúng vai trò.
 * `prompt`: true khi người dùng vừa bấm nút (được gọi requestPermission);
 * false khi quyền đã cấp sẵn (đồng bộ lại subscription không hiện popup).
 */
async function saveSubscription(role: PushRole, prompt: boolean): Promise<PushResult> {
  if (!isPushSupported()) return { ok: false, error: 'NOT_SUPPORTED' }

  const vapidKey = await getVapidPublicKey()
  if (!vapidKey) return { ok: false, error: 'VAPID_KEY_MISSING' }

  try {
    if (Notification.permission === 'default') {
      if (!prompt) return { ok: false, error: 'PERMISSION_DENIED' }
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') return { ok: false, error: 'PERMISSION_DENIED' }
    } else if (Notification.permission !== 'granted') {
      return { ok: false, error: 'PERMISSION_DENIED' }
    }

    const reg = await navigator.serviceWorker.ready
    let sub = await reg.pushManager.getSubscription()
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
      })
    }

    const p256dh = keyToBase64(sub.getKey('p256dh'))
    const auth = keyToBase64(sub.getKey('auth'))
    if (!p256dh || !auth) return { ok: false, error: 'SUBSCRIBE_FAILED' }

    const rpcName = role === 'admin' ? 'upsert_admin_push_subscription' : 'upsert_push_subscription'
    const { error } = await supabase.rpc(rpcName, {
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

/** Bật thông báo đẩy cho khách: xin quyền (nếu cần) → subscribe → lưu DB. */
export async function subscribePush(): Promise<PushResult> {
  return saveSubscription('customer', true)
}

/** Đồng bộ subscription khách khi quyền đã được cấp (không hiện popup). */
export async function ensurePushSubscription(): Promise<PushResult> {
  if (!isPushSupported() || Notification.permission !== 'granted') {
    return { ok: false, error: 'PERMISSION_NOT_GRANTED' }
  }
  return saveSubscription('customer', false)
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
  return saveSubscription('admin', true)
}

/** Đồng bộ subscription admin khi quyền đã được cấp (không hiện popup). */
export async function ensureAdminPushSubscription(): Promise<PushResult> {
  if (!isPushSupported() || Notification.permission !== 'granted') {
    return { ok: false, error: 'PERMISSION_NOT_GRANTED' }
  }
  return saveSubscription('admin', false)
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
