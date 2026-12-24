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
  if (audioCtx && audioCtx.state !== 'closed') return audioCtx
  const Ctor = getAudioCtor()
  if (!Ctor) return null
  try {
    audioCtx = new Ctor()
  } catch {
    return null
  }
  return audioCtx
}

/** Phát một mẫu im lặng để mở khoá Web Audio trên iOS/Safari trong cử chỉ đầu. */
function primeAudioContext(ctx: AudioContext): void {
  try {
    const buffer = ctx.createBuffer(1, 1, 22050)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(ctx.destination)
    source.start(0)
  } catch {
    // Không quan trọng; resume() vẫn là đường chính.
  }
}

function unlockAudio(): void {
  const ctx = getAudioContext()
  if (!ctx) return
  primeAudioContext(ctx)
  if (ctx.state !== 'running') void ctx.resume().catch(() => {})
}

/** Mở khoá AudioContext theo cử chỉ người dùng đầu tiên (chính sách autoplay). */
export function installNotificationAudioUnlock(): () => void {
  if (typeof window === 'undefined' || unlockInstalled) return () => {}
  unlockInstalled = true
  // capture=true để không bị phần tử nào chặn sự kiện trước khi tới window.
  const onVisible = () => {
    if (document.visibilityState !== 'visible') return
    const ctx = getAudioContext()
    if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => {})
  }
  window.addEventListener('pointerdown', unlockAudio, { passive: true, capture: true })
  window.addEventListener('keydown', unlockAudio, { capture: true })
  window.addEventListener('touchstart', unlockAudio, { passive: true, capture: true })
  document.addEventListener('visibilitychange', onVisible)
  return () => {
    window.removeEventListener('pointerdown', unlockAudio, { capture: true })
    window.removeEventListener('keydown', unlockAudio, { capture: true })
    window.removeEventListener('touchstart', unlockAudio, { capture: true })
    document.removeEventListener('visibilitychange', onVisible)
    unlockInstalled = false
  }
}

function scheduleNotificationTone(ctx: AudioContext): void {
  const now = ctx.currentTime + 0.01
  const master = ctx.createGain()
  master.gain.setValueAtTime(0.0001, now)
  master.gain.exponentialRampToValueAtTime(0.22, now + 0.02)
  master.gain.exponentialRampToValueAtTime(0.22, now + 0.2)
  master.gain.exponentialRampToValueAtTime(0.0001, now + 0.55)
  master.connect(ctx.destination)

  const first = ctx.createOscillator()
  first.type = 'sine'
  first.frequency.setValueAtTime(880, now)
  first.connect(master)
  first.start(now)
  first.stop(now + 0.2)

  const second = ctx.createOscillator()
  second.type = 'sine'
  second.frequency.setValueAtTime(1318.5, now + 0.18)
  second.connect(master)
  second.start(now + 0.18)
  second.stop(now + 0.55)
}

/**
 * Phát âm thanh thông báo: hai nốt ngắn đi lên để phân biệt với âm thanh media.
 * Nếu AudioContext còn suspended thì đợi resume() xong mới phát; không ném lỗi.
 */
export function playNotificationSound(): void {
  const ctx = getAudioContext()
  if (!ctx) return
  const play = () => {
    try {
      if (ctx.state === 'running') scheduleNotificationTone(ctx)
    } catch {
      // Trình duyệt chặn âm thanh: bỏ qua.
    }
  }
  if (ctx.state === 'running') {
    play()
    return
  }
  try {
    void ctx.resume().then(play).catch(() => {})
  } catch {
    // Bỏ qua.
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

type PushMessageData = {
  type?: string
  payload?: PushMessagePayload
  deliveryId?: string
}

/**
 * Nghe message `nhungocho-push` do service worker gửi khi tab đang visible.
 * Gửi ack lại cho SW để SW biết in-app đã hiện; SW chỉ bỏ OS notification khi
 * nhận ack từ tab đang focus (nếu không nhận được, SW vẫn hiện OS notification).
 */
export function subscribeServiceWorkerPush(handler: (payload: PushMessagePayload) => void): () => void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return () => {}
  const onMessage = (event: MessageEvent) => {
    const data = event.data as PushMessageData | null
    if (!data || data.type !== 'nhungocho-push') return
    let focused = false
    try {
      focused = document.visibilityState === 'visible' && document.hasFocus()
    } catch {
      focused = false
    }
    try {
      handler(data.payload ?? {})
    } finally {
      const port = event.ports?.[0]
      if (port && data.deliveryId) {
        port.postMessage({
          type: 'nhungocho-push-ack',
          deliveryId: data.deliveryId,
          focused,
        })
      }
    }
  }
  navigator.serviceWorker.addEventListener('message', onMessage)
  return () => navigator.serviceWorker.removeEventListener('message', onMessage)
}

/** Hook nhỏ để đăng ký unlock âm thanh một lần khi layout mount. */
export function useNotificationAudioUnlock(): void {
  useEffect(() => installNotificationAudioUnlock(), [])
}
