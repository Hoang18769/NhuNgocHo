import { useEffect } from 'react'
import { toast } from 'sonner'

// FR-20/FR-30: trung tâm thông báo phía client.
// - Âm báo kiểu notification (Web Audio, hai nốt ngắn) — không phải media.
// - Toast in-app khử trùng theo key.
// - Nhận message từ Service Worker khi app đang mở/visible (thay vì OS push).

// ---------------- Âm thanh thông báo ----------------

let audioCtx: AudioContext | null = null
let unlockInstalled = false

function getAudioCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ?? null
}

function getAudioContext(): AudioContext | null {
  if (audioCtx) return audioCtx
  const Ctor = getAudioCtor()
  if (!Ctor) return null
  try {
    audioCtx = new Ctor()
  } catch {
    return null
  }
  return audioCtx
}

/** Mở khoá AudioContext theo cử chỉ người dùng đầu tiên (chính sách autoplay). */
export function installNotificationAudioUnlock(): () => void {
  if (typeof window === 'undefined' || unlockInstalled) return () => {}
  unlockInstalled = true
  const unlock = () => {
    const ctx = getAudioContext()
    if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => {})
  }
  window.addEventListener('pointerdown', unlock, { passive: true })
  window.addEventListener('keydown', unlock)
  window.addEventListener('touchstart', unlock, { passive: true })
  return () => {
    window.removeEventListener('pointerdown', unlock)
    window.removeEventListener('keydown', unlock)
    window.removeEventListener('touchstart', unlock)
    unlockInstalled = false
  }
}

/**
 * Phát âm thanh thông báo: hai nốt ngắn (cuối 5 xuống 3? không — đi lên nhẹ)
 * để phân biệt với âm thanh phát media. Không ném lỗi nếu trình duyệt chặn.
 */
export function playNotificationSound(): void {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    const now = ctx.currentTime
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45)
    gain.connect(ctx.destination)

    const first = ctx.createOscillator()
    first.type = 'sine'
    first.frequency.setValueAtTime(880, now)
    const second = ctx.createOscillator()
    second.type = 'sine'
    second.frequency.setValueAtTime(1318.5, now + 0.14)

    first.connect(gain)
    second.connect(gain)
    first.start(now)
    first.stop(now + 0.16)
    second.start(now + 0.14)
    second.stop(now + 0.45)
  } catch {
    // Trình duyệt chặn âm thanh: bỏ qua.
  }
}

// ---------------- Toast in-app khử trùng ----------------

const recentKeys = new Map<string, { at: number; ttl: number }>()
const DEFAULT_DEDUPE_MS = 4000

export type InAppNotification = {
  /** Khoá khử trùng (thường là id thực thể). */
  key: string
  title: string
  body: string
  onClick?: () => void
  duration?: number
  /** Mặc định true. Route chat truyền false để chỉ in-app, không âm thanh. */
  sound?: boolean
  /** Cửa sổ khử trùng giữa realtime và push cho cùng một sự kiện (ms). */
  dedupeMs?: number
}

export function showInAppNotification({
  key,
  title,
  body,
  onClick,
  duration = 5000,
  sound = true,
  dedupeMs = DEFAULT_DEDUPE_MS,
}: InAppNotification): boolean {
  const now = Date.now()
  for (const [k, entry] of recentKeys) {
    if (now - entry.at >= entry.ttl) recentKeys.delete(k)
  }
  const last = recentKeys.get(key)
  if (last && now - last.at < last.ttl) return false
  recentKeys.set(key, { at: now, ttl: dedupeMs })

  toast.custom(
    (t) => (
      <div
        onClick={() => {
          onClick?.()
          toast.dismiss(t)
        }}
        role="status"
        style={{
          background: 'var(--color-surface, #fff)',
          color: 'var(--color-text, #1f1a14)',
          border: '1px solid var(--color-border, #e5e0d8)',
          borderRadius: '12px',
          padding: '10px 14px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
          cursor: onClick ? 'pointer' : 'default',
          minWidth: '240px',
          maxWidth: '360px',
        }}
      >
        <div style={{ fontWeight: 700, marginBottom: 2 }}>{title}</div>
        <div style={{ fontSize: 13, opacity: 0.85 }}>{body}</div>
      </div>
    ),
    { id: `app-${key}`, duration },
  )
  if (sound) playNotificationSound()
  return true
}

// ---------------- Service Worker → app ----------------

export type PushMessagePayload = {
  title?: string
  body?: string
  url?: string
  tag?: string
  notification_id?: number
  type?: string
}

/** Nghe message `nhungocho-push` do service worker gửi khi tab đang visible. */
export function subscribeServiceWorkerPush(handler: (payload: PushMessagePayload) => void): () => void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return () => {}
  const onMessage = (event: MessageEvent) => {
    const data = event.data as { type?: string; payload?: PushMessagePayload } | null
    if (!data || data.type !== 'nhungocho-push') return
    handler(data.payload ?? {})
  }
  navigator.serviceWorker.addEventListener('message', onMessage)
  return () => navigator.serviceWorker.removeEventListener('message', onMessage)
}

/** Hook nhỏ để đăng ký unlock âm thanh một lần khi layout mount. */
export function useNotificationAudioUnlock(): void {
  useEffect(() => installNotificationAudioUnlock(), [])
}
