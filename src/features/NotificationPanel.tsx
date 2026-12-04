import { useEffect } from 'react'
import { NavLink } from 'react-router-dom'
import { BellOff, X } from 'lucide-react'

/**
 * C-13 (một phần) — Trung tâm thông báo dạng modal, mở từ biểu tượng chuông.
 *
 * Mở tại chỗ (không đổi route/tab) theo yêu cầu thiết kế. Danh sách thật cần
 * đăng nhập và RPC đánh dấu đã đọc (spec C-13); phần đó thuộc Phase 5, nên
 * hiện trạng thái rỗng kèm lối sang trang đầy đủ.
 */
export function NotificationPanel({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <div
      className={open ? 'notif-layer is-open' : 'notif-layer'}
      aria-hidden={!open}
      inert={!open}
    >
      <div className="notif-overlay" role="presentation" onClick={onClose} />

      <section className="notif" role="dialog" aria-modal="true" aria-label="Thông báo">
        <header className="notif__head">
          <h2 className="notif__title">Thông báo</h2>
          <button
            type="button"
            className="receipt__close"
            onClick={onClose}
            aria-label="Đóng thông báo"
          >
            <X aria-hidden="true" />
          </button>
        </header>

        <div className="notif__body">
          <div className="notif__empty">
            <BellOff aria-hidden="true" />
            <p className="notif__empty-title">Chưa có thông báo</p>
            <p className="notif__empty-desc">
              Khi đơn đổi trạng thái, quán sẽ báo cho bạn ở đây.
            </p>
          </div>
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
