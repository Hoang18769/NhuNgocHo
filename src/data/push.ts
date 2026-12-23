// FR-20: Web Push client — bật/tắt thông báo đẩy.
//
// Sử dụng VAPID public key từ env (VITE_VAPID_PUBLIC_KEY).
// Subscription lưu vào DB qua RPC upsert_push_subscription / delete_push_subscription.

import { supabase } from '@/lib/supabase'

/** Chuyển base64url → Uint8Array (cho applicationServerKey). */
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const arr = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i)
  return arr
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

/** Kiểm tra đã subscribe chưa. */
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

/** Bật thông báo đẩy: xin quyền → subscribe → lưu vào DB. */
export async function subscribePush(): Promise<{ ok: boolean; error?: string }> {
  if (!isPushSupported()) return { ok: false, error: 'NOT_SUPPORTED' }

  const vapidKey = await getVapidPublicKey()
  if (!vapidKey) return { ok: false, error: 'VAPID_KEY_MISSING' }

  try {
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') return { ok: false, error: 'PERMISSION_DENIED' }

    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
    })

    const p256dh = btoa(String.fromCharCode(...new Uint8Array(sub.getKey('p256dh')!)))
    const auth = btoa(String.fromCharCode(...new Uint8Array(sub.getKey('auth')!)))

    const { error } = await supabase.rpc('upsert_push_subscription', {
      p_endpoint: sub.endpoint,
      p_p256dh: p256dh,
      p_auth: auth,
      p_user_agent: navigator.userAgent,
    })
    if (error) {
      // Huỷ subscription nếu lưu DB thất bại
      await sub.unsubscribe()
      return { ok: false, error: error.message }
    }

    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'SUBSCRIBE_FAILED' }
  }
}

/** Tắt thông báo đẩy: huỷ subscription → xoá khỏi DB. */
export async function unsubscribePush(): Promise<{ ok: boolean; error?: string }> {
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
export async function subscribeAdminPush(): Promise<{ ok: boolean; error?: string }> {
  if (!isPushSupported()) return { ok: false, error: 'NOT_SUPPORTED' }

  const vapidKey = await getVapidPublicKey()
  if (!vapidKey) return { ok: false, error: 'VAPID_KEY_MISSING' }

  try {
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') return { ok: false, error: 'PERMISSION_DENIED' }

    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
    })

    const p256dh = btoa(String.fromCharCode(...new Uint8Array(sub.getKey('p256dh')!)))
    const auth = btoa(String.fromCharCode(...new Uint8Array(sub.getKey('auth')!)))

    const { error } = await supabase.rpc('upsert_admin_push_subscription', {
      p_endpoint: sub.endpoint,
      p_p256dh: p256dh,
      p_auth: auth,
      p_user_agent: navigator.userAgent,
    })
    if (error) {
      await sub.unsubscribe()
      return { ok: false, error: error.message }
    }
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'SUBSCRIBE_FAILED' }
  }
}

/** Tắt thông báo đẩy cho admin. */
export async function unsubscribeAdminPush(): Promise<{ ok: boolean; error?: string }> {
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