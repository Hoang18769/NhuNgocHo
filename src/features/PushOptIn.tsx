import { useCallback, useEffect, useState } from 'react'
import {
  ensureAdminPushSubscription,
  ensurePushSubscription,
  getPushPermission,
  isPushSupported,
  prefetchVapidPublicKey,
  subscribeAdminPush,
  subscribePush,
  type PushRole,
} from '@/data/push'

const DISMISS_KEY_PREFIX = 'nhungocho.pushOptInDismissed.'
const lastSyncedAt: Partial<Record<PushRole, number>> = {}

function dismissKey(role: PushRole): string {
  return `${DISMISS_KEY_PREFIX}${role}`
}

function wasDismissed(role: PushRole): boolean {
  try {
    return localStorage.getItem(dismissKey(role)) === '1'
  } catch {
    return false
  }
}

function ensureForRole(role: PushRole) {
  return role === 'admin' ? ensureAdminPushSubscription() : ensurePushSubscription()
}

function describePushError(error?: string): string {
  switch (error) {
    case 'PERMISSION_DENIED':
      return 'Bạn đã từ chối quyền thông báo. Có thể bật lại trong cài đặt trình duyệt.'
    case 'PERMISSION_NOT_GRANTED':
      return 'Trình duyệt chưa cấp quyền thông báo cho trang này.'
    case 'NOT_SUPPORTED':
      return 'Thiết bị này không hỗ trợ thông báo đẩy.'
    case 'VAPID_KEY_MISSING':
      return 'Không tải được cấu hình thông báo đẩy. Kiểm tra mạng rồi thử lại.'
    case 'LOGIN_REQUIRED':
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
    case 'NOT_ADMIN':
      return 'Tài khoản này không có quyền quản trị.'
    default:
      return error
        ? `Chưa bật được thông báo (${error.slice(0, 120)}). Vui lòng thử lại.`
        : 'Chưa bật được thông báo. Vui lòng thử lại.'
  }
}

export type PushOptInState = {
  open: boolean
  busy: boolean
  message: string | null
  enable: () => Promise<void>
  dismiss: () => void
}

/**
 * Sau khi đăng nhập: nếu quyền thông báo đang ở trạng thái `default` thì mời
 * người dùng bật một lần (có giải thích, nhớ "Để sau"). Nếu đã cấp quyền thì
 * tự đồng bộ subscription không hỏi lại — đúng yêu cầu "chỉ cần cấp quyền".
 */
export function usePushOptIn(role: PushRole, active: boolean): PushOptInState {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!active) {
      setOpen(false)
      setMessage(null)
      return
    }
    if (!isPushSupported()) return
    prefetchVapidPublicKey()
    let cancelled = false

    const syncGranted = (force: boolean) => {
      const now = Date.now()
      const last = lastSyncedAt[role]
      if (!force && last && now - last < 60_000) return
      void ensureForRole(role).then((result) => {
        if (cancelled) return
        if (result.ok) {
          lastSyncedAt[role] = Date.now()
          setMessage(null)
        } else {
          setMessage(
            `Chưa đồng bộ được thông báo đẩy trên thiết bị này: ${describePushError(result.error)}`,
          )
        }
      })
    }

    const check = () => {
      if (cancelled || !isPushSupported()) return
      const permission = getPushPermission()
      if (permission === 'granted') {
        setOpen(false)
        syncGranted(false)
        return
      }
      if (permission === 'default' && !wasDismissed(role)) {
        setOpen(true)
      } else {
        setOpen(false)
      }
    }

    check()
    // Quay lại app sau khi cấp quyền trong cài đặt trình duyệt → tự đồng bộ.
    const onVisible = () => {
      if (document.visibilityState === 'visible') check()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [role, active])

  const enable = useCallback(async () => {
    setBusy(true)
    try {
      const result = await (role === 'admin' ? subscribeAdminPush() : subscribePush())
      if (result.ok) {
        lastSyncedAt[role] = Date.now()
        setMessage(null)
        setOpen(false)
        return
      }
      setMessage(describePushError(result.error))
      setOpen(false)
    } finally {
      setBusy(false)
    }
  }, [role])

  const dismiss = useCallback(() => {
    try {
      localStorage.setItem(dismissKey(role), '1')
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage.
    }
    setOpen(false)
    setMessage(null)
  }, [role])

  return { open, busy, message, enable, dismiss }
}

/** Banner hỏi quyền thông báo có giải thích rõ, nút "Để sau". */
export function PushOptInPrompt({
  open,
  busy,
  message,
  onEnable,
  onDismiss,
  audience,
}: {
  open: boolean
  busy: boolean
  message: string | null
  onEnable: () => void
  onDismiss: () => void
  audience: 'customer' | 'admin'
}) {
  if (!open && !message) return null
  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Bật thông báo"
      style={{
        position: 'fixed',
        left: 16,
        right: 16,
        bottom: 88,
        margin: '0 auto',
        maxWidth: 440,
        zIndex: 60,
        background: 'var(--color-surface, #fff)',
        color: 'var(--color-text, #1f1a14)',
        border: '1px solid var(--color-border, #e5e0d8)',
        borderRadius: 14,
        padding: '14px 16px',
        boxShadow: '0 10px 28px rgba(0,0,0,0.18)',
      }}
    >
      {message ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <p style={{ margin: 0, fontSize: 13, flex: 1 }} role="status">{message}</p>
          <button type="button" className="button button--ghost button--sm" onClick={onDismiss}>
            Đóng
          </button>
          <button type="button" className="button button--primary button--sm" onClick={onEnable} disabled={busy}>
            {busy ? 'Đang thử…' : 'Thử lại'}
          </button>
        </div>
      ) : (
        <>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Bật thông báo</div>
          <p style={{ margin: '0 0 10px', fontSize: 13, opacity: 0.85 }}>
            {audience === 'admin'
              ? 'Nhận báo đơn mới, tin nhắn khách và nhắc duyệt đơn ngay trên thiết bị này, kể cả khi không mở ứng dụng.'
              : 'Nhận cập nhật đơn hàng và tin nhắn từ quán trên thiết bị này, kể cả khi không mở ứng dụng.'}
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="button button--ghost button--sm" onClick={onDismiss} disabled={busy}>
              Để sau
            </button>
            <button type="button" className="button button--primary button--sm" onClick={onEnable} disabled={busy}>
              {busy ? 'Đang bật…' : 'Bật thông báo'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
