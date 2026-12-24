import { useCallback, useEffect, useState } from 'react'
import { Bell, CheckCheck, ChevronRight, Loader2, PackageCheck, Tag, Truck } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { CustomerPage, CustomerPanel } from './CustomerScreenUI'
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/data/customerActivity'
import type { Notification } from '@/data/customerActivity'
import { getCurrentCustomer } from '@/data/customerAuth'
import { friendlyDataError } from '@/lib/errors'
import { notifyError } from '@/lib/notify'
import { formatDateTime } from '@/lib/datetime'
import {
  isPushSupported,
  isPushSubscribed,
  subscribeGuestPush,
  subscribePush,
  unsubscribeGuestPush,
  unsubscribePush,
} from '@/data/push'
import { describePushError } from '@/lib/pushErrors'
import { supabase } from '@/lib/supabase'
import { customerNotificationTarget, notificationTitle } from '@/lib/notificationText'

const ICONS = { order: PackageCheck, ready: Truck, offer: Tag } as const

function iconFor(type: string) {
  if (type.includes('ready')) return ICONS.ready
  if (type.includes('offer') || type.includes('promo')) return ICONS.offer
  return ICONS.order
}

/**
 * C-13 — Thông báo (FR-20, BR-56).
 *
 * Đọc bảng `notifications`. Chưa đăng nhập hoặc chưa có thông báo thì hiện
 * hướng dẫn, không hiện thông báo mẫu.
 */
export function C13Notifications() {
  const navigate = useNavigate()
  const [notices, setNotices] = useState<Notification[]>([])
  const [customerId, setCustomerId] = useState<number | null>(null)
  const [state, setState] = useState<'loading' | 'guest' | 'error' | 'ready'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [pushSupported, setPushSupported] = useState(false)
  const [pushSubscribed, setPushSubscribed] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)
  const [pushMessage, setPushMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    setState('loading')
    setError(null)
    try {
      const customer = await getCurrentCustomer()
      // Kiểm tra trạng thái push cho cả khách đăng nhập và khách vãng lai (BR-57).
      const supported = isPushSupported()
      setPushSupported(supported)
      setPushSubscribed(supported ? await isPushSubscribed() : false)
      if (!customer) {
        setCustomerId(null)
        setNotices([])
        setState('guest')
        return
      }
      setCustomerId(customer.id)
      setNotices(await fetchNotifications())
      setState('ready')
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
      setState('error')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // Realtime: nhận thông báo mới live (sau khi migration thêm notifications vào publication).
  useEffect(() => {
    if (customerId === null) return
    const channel = supabase
      .channel(`notifications-customer-${customerId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `customer_id=eq.${customerId}` },
        (payload) => {
          const row = payload.new as Notification
          setNotices((prev) => (prev.some((n) => n.id === row.id) ? prev : [row, ...prev]))
        },
      )
      .subscribe()
    return () => { void supabase.removeChannel(channel) }
  }, [customerId])

  async function markAllRead() {
    try {
      await markAllNotificationsRead()
      setNotices((rows) => rows.map((row) => ({ ...row, read_at: row.read_at ?? new Date().toISOString() })))
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
    }
  }

  async function markRead(id: number) {
    try {
      await markNotificationRead(id)
      setNotices((rows) =>
        rows.map((row) => (row.id === id ? { ...row, read_at: row.read_at ?? new Date().toISOString() } : row)),
      )
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
    }
  }

  const unread = notices.filter((row) => row.read_at === null).length
  const isGuest = state === 'guest'

  async function togglePush() {
    setPushBusy(true)
    setPushMessage(null)
    try {
      if (pushSubscribed) {
        const result = isGuest ? await unsubscribeGuestPush() : await unsubscribePush()
        if (result.ok) {
          setPushSubscribed(false)
          setPushMessage('Đã tắt thông báo đẩy.')
        } else {
          setPushMessage(result.error ?? 'Không tắt được thông báo.')
        }
      } else {
        const result = isGuest ? await subscribeGuestPush() : await subscribePush()
        if (result.ok) {
          setPushSubscribed(true)
          setPushMessage('Đã bật thông báo đẩy.')
        } else {
          setPushMessage(describePushError(result.error))
        }
      }
    } catch (err) {
      setPushMessage(err instanceof Error ? err.message : 'Lỗi không xác định.')
    } finally {
      setPushBusy(false)
    }
  }

  const pushPanel = (
    <CustomerPanel title="Thông báo trên thiết bị" description="Chỉ cần cấp quyền thông báo: trong ứng dụng sẽ hiện thông báo, khi không mở ứng dụng điện thoại sẽ nhận thông báo đẩy.">
      {pushSupported ? (
        <div className="customer-push-toggle">
          <button
            type="button"
            className={`button ${pushSubscribed ? 'button--secondary' : 'button--primary'}`}
            onClick={() => void togglePush()}
            disabled={pushBusy}
          >
            {pushBusy ? 'Đang xử lý…' : pushSubscribed ? 'Tắt thông báo đẩy' : 'Bật thông báo đẩy'}
          </button>
          {pushMessage ? <p className="customer-form-message" role="status">{pushMessage}</p> : null}
          <p className="customer-inline-note">
            {pushSubscribed
              ? isGuest
                ? 'Bạn sẽ nhận tin quán trả lời chat và cập nhật đơn vãng lai cả khi không mở ứng dụng.'
                : 'Bạn sẽ nhận thông báo đơn hàng và tin nhắn từ quán cả khi không mở ứng dụng.'
              : 'Bật một lần để nhận thông báo khi đóng ứng dụng hoặc tắt màn hình.'}
          </p>
          {isGuest ? (
            <p className="customer-inline-note">
              Không cần đăng nhập: thông báo gắn với thiết bị này cho chat và đơn vãng lai. Tắt thông báo hoặc xoá dữ liệu trình duyệt thì thôi nhận.
            </p>
          ) : null}
        </div>
      ) : (
        <div className="customer-ios-tip">
          <strong>Thiết bị không hỗ trợ</strong>
          <p>Trình duyệt này không hỗ trợ thông báo đẩy. Thử dùng Chrome hoặc Safari trên điện thoại.</p>
        </div>
      )}
      <div className="customer-ios-tip">
        <strong>Dùng iPhone hoặc iPad?</strong>
        <p>
          Mở trang trong Safari, chạm nút Chia sẻ rồi chọn <b>Thêm vào Màn hình chính</b> để cài trang như một ứng dụng.
          Thông báo đẩy chỉ hoạt động sau khi cài.
        </p>
      </div>
    </CustomerPanel>
  )

  const conditionsPanel = (
    <CustomerPanel title="Điều kiện nhận thông báo" description="Để biết khi nào bạn sẽ nhận được thông báo.">
      <ul className="customer-inline-note" style={{ paddingLeft: '1.25rem', margin: 0 }}>
        <li><strong>Khi đang mở ứng dụng:</strong> thông báo hiện trong app kèm âm thanh thông báo. Riêng khi đang ở trang Chat thì chỉ hiện thông báo trong app, không phát âm thanh.</li>
        <li><strong>Khi không mở tab hoặc đóng ứng dụng:</strong> điện thoại nhận thông báo đẩy (OS), miễn là đã cấp quyền thông báo cho trình duyệt/ứng dụng.</li>
        <li><strong>Chat:</strong> tin nhắn mới từ quán hiện ngay trong app; khi đóng ứng dụng sẽ nhận thông báo đẩy nếu đã bật. Khách vãng lai đã bật thông báo cũng nhận thông báo đẩy khi quán trả lời chat.</li>
        <li><strong>Đơn hàng:</strong> khi quán duyệt, huỷ, gửi đề xuất, cộng thời gian hoặc món sẵn sàng sẽ có thông báo. Khách vãng lai đã bật thông báo cũng nhận thông báo đẩy cho đơn vãng lai.</li>
      </ul>
    </CustomerPanel>
  )

  if (isGuest) {
    return (
      <CustomerPage title="Thông báo" description="Cập nhật về đơn hàng và những điều mới từ Như Ngọc Hồ.">
        {error ? <p className="customer-form-message" role="alert">{error}</p> : null}
        <CustomerPanel title="Cần đăng nhập">
          <div className="customer-empty-state">
            <Bell aria-hidden="true" />
            <strong>Đăng nhập để xem lịch sử thông báo</strong>
            <p>Thông báo về đơn hàng và tin nhắn sẽ hiển thị tại đây khi bạn đăng nhập. Khách vãng lai vẫn bật được thông báo đẩy trên thiết bị ở mục bên dưới.</p>
            <Link to="/login?returnTo=/notifications" className="button button--primary">Đăng nhập</Link>
          </div>
        </CustomerPanel>
        {pushPanel}
        {conditionsPanel}
      </CustomerPage>
    )
  }

  return (
    <CustomerPage title="Thông báo" description="Cập nhật về đơn hàng và những điều mới từ Như Ngọc Hồ.">
      {error ? <p className="customer-form-message" role="alert">{error}</p> : null}

      <CustomerPanel
        title={unread ? `${unread} thông báo chưa đọc` : state === 'ready' ? 'Bạn đã xem hết thông báo' : 'Thông báo'}
        action={
          unread ? (
            <button type="button" className="customer-text-button" onClick={() => void markAllRead()}>
              <CheckCheck aria-hidden="true" /> Đánh dấu đã đọc
            </button>
          ) : undefined
        }
      >
        {state === 'loading' ? (
          <div className="customer-empty-state">
            <Loader2 aria-hidden="true" className="spin" />
            <strong>Đang tải…</strong>
          </div>
        ) : state === 'error' ? (
          <div className="customer-empty-state">
            <strong>Chưa tải được thông báo</strong>
            <button type="button" className="button button--secondary" onClick={() => void load()}>Thử lại</button>
          </div>
        ) : notices.length === 0 ? (
          <div className="customer-empty-state">
            <Bell aria-hidden="true" />
            <strong>Chưa có thông báo</strong>
            <p>Khi quán cập nhật đơn hàng, thông báo sẽ hiện ở đây.</p>
          </div>
        ) : (
          <div className="customer-notification-list">
            {notices.map((notice) => {
              const Icon = iconFor(notice.type)
              const isUnread = notice.read_at === null
              return (
                <article className={`customer-notification${isUnread ? ' is-unread' : ''}`} key={notice.id}>
                  <span className="customer-notification__icon"><Icon aria-hidden="true" /></span>
                  <div className="customer-notification__body">
                    <div className="customer-notification__heading">
                      <strong>{notificationTitle(notice.type)}</strong>
                      {isUnread ? <span aria-label="Chưa đọc" /> : null}
                    </div>
                    <p>{notice.body}</p>
                    <time>{formatDateTime(notice.created_at)}</time>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void markRead(notice.id)
                      const target = customerNotificationTarget(notice.type, notice.order_id)
                      if (target !== '/notifications') navigate(target)
                    }}
                    className="customer-notification__link"
                    aria-label={isUnread ? 'Đánh dấu đã đọc' : 'Xem đơn'}
                  >
                    <ChevronRight aria-hidden="true" />
                  </button>
                </article>
              )
            })}
          </div>
        )}
      </CustomerPanel>

      {pushPanel}
      {conditionsPanel}
    </CustomerPage>
  )
}
