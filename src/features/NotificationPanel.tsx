import { useCallback, useEffect, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { BellOff, Loader2, X } from 'lucide-react'
import { fetchNotifications, markAllNotificationsRead, markNotificationRead } from '@/data/customerActivity'
import type { Notification } from '@/data/customerActivity'
import { customerNotificationTarget, notificationTitle } from '@/lib/notificationText'
import { formatDateTime } from '@/lib/datetime'

/**
 * C-13 (một phần) — Trung tâm thông báo dạng modal, mở từ biểu tượng chuông.
 * Đọc bảng `notifications` thật của khách đang đăng nhập.
 */
export function NotificationPanel({
  open,
  onClose,
  onChanged,
}: {
  open: boolean
  onClose: () => void
  onChanged?: () => void
}) {
  const navigate = useNavigate()
  const [notices, setNotices] = useState<Notification[]>([])
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')

  const load = useCallback(async () => {
    setState('loading')
    try {
      const rows = await fetchNotifications()
      setNotices(rows)
      setState('ready')
    } catch {
      setState('error')
    }
  }, [])

  useEffect(() => {
    if (!open) return
    void load()
  }, [open, load])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const unread = notices.filter((row) => row.read_at === null).length

  async function markAllRead() {
    try {
      await markAllNotificationsRead()
      setNotices((rows) => rows.map((row) => ({ ...row, read_at: row.read_at ?? new Date().toISOString() })))
      onChanged?.()
    } catch {
      // Bỏ qua; lần mở sau sẽ tải lại.
    }
  }

  async function openNotice(notice: Notification) {
    if (notice.read_at === null) {
      try {
        await markNotificationRead(notice.id)
        setNotices((rows) =>
          rows.map((row) => (row.id === notice.id ? { ...row, read_at: new Date().toISOString() } : row)),
        )
        onChanged?.()
      } catch {
        // Vẫn cho điều hướng.
      }
    }
    onClose()
    navigate(customerNotificationTarget(notice.type, notice.order_id))
  }

  return (
    <div
      className={open ? 'notif-layer is-open' : 'notif-layer'}
      aria-hidden={!open}
      inert={!open}
    >
      <div className="notif-overlay" role="presentation" onClick={onClose} />

      <section className="notif" role="dialog" aria-modal="true" aria-label="Thông báo">
        <header className="notif__head">
          <h2 className="notif__title">
            Thông báo{unread > 0 ? ` (${unread})` : ''}
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {unread > 0 ? (
              <button type="button" className="customer-text-button" onClick={() => void markAllRead()}>
                Đã đọc hết
              </button>
            ) : null}
            <button
              type="button"
              className="receipt__close"
              onClick={onClose}
              aria-label="Đóng thông báo"
            >
              <X aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="notif__body">
          {state === 'loading' ? (
            <div className="notif__empty">
              <Loader2 aria-hidden="true" className="spin" />
              <p className="notif__empty-title">Đang tải…</p>
            </div>
          ) : state === 'error' ? (
            <div className="notif__empty">
              <p className="notif__empty-title">Chưa tải được thông báo</p>
              <button type="button" className="button button--secondary" onClick={() => void load()}>
                Thử lại
              </button>
            </div>
          ) : notices.length === 0 ? (
            <div className="notif__empty">
              <BellOff aria-hidden="true" />
              <p className="notif__empty-title">Chưa có thông báo</p>
              <p className="notif__empty-desc">
                Khi đơn đổi trạng thái, quán sẽ báo cho bạn ở đây.
              </p>
            </div>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {notices.map((notice) => {
                const isUnread = notice.read_at === null
                return (
                  <li key={notice.id}>
                    <button
                      type="button"
                      onClick={() => void openNotice(notice)}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        border: '1px solid var(--color-border, #e5e0d8)',
                        borderRadius: 10,
                        padding: '10px 12px',
                        background: isUnread ? 'var(--color-surface-muted, #f7f4ef)' : 'transparent',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <strong>{notificationTitle(notice.type)}</strong>
                        {isUnread ? <span aria-label="Chưa đọc" style={{ width: 8, height: 8, borderRadius: '50%', background: '#2563eb', marginTop: 6 }} /> : null}
                      </div>
                      <p style={{ margin: '4px 0', fontSize: 13 }}>{notice.body}</p>
                      <time style={{ fontSize: 11, opacity: 0.65 }}>{formatDateTime(notice.created_at)}</time>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <footer className="notif__foot">
          <NavLink to="/notifications" className="button button--secondary button--block" onClick={onClose}>
            Xem trang thông báo
          </NavLink>
          <NavLink to="/settings" className="notif__settings" onClick={onClose}>
            Cài đặt nhận thông báo
          </NavLink>
        </footer>
      </section>
    </div>
  )
}
