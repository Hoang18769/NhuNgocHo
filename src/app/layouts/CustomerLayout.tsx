import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Bell,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  ShoppingBag,
  UserRound,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatVnd } from '@/lib/money'
import { ReceiptPanel } from '@/features/ReceiptPanel'
import { NotificationPanel } from '@/features/NotificationPanel'
import { useCart } from '@/features/cart'
import { supabase } from '@/lib/supabase'
import { CUSTOMER_UPDATED_EVENT, getCurrentCustomer } from '@/data/customerAuth'
import { ensureConversation, fetchUnreadNotificationCount } from '@/data/customerActivity'
import { CHANGE_PIN_PATH, isPinChangeLocked } from '@/app/pinGate'
import type { Notification } from '@/data/customerActivity'
import { customerNotificationTarget, notificationTitle } from '@/lib/notificationText'
import {
  showInAppNotification,
  subscribeServiceWorkerPush,
  useNotificationAudioUnlock,
} from '@/features/notificationCenter'
import { PushOptInPrompt, usePushOptIn } from '@/features/PushOptIn'
import {
  CUSTOMER_MORE_ICON,
  CUSTOMER_MORE_NAV,
  CUSTOMER_PRIMARY_NAV,
  CUSTOMER_SIDEBAR_NAV,
  isMoreRoute,
} from './customerNav'

const SIDEBAR_KEY = 'nhungocho.sidebarExpanded'

function readSidebarExpanded(): boolean {
  try {
    const stored = sessionStorage.getItem(SIDEBAR_KEY)
    return stored === null || stored === '1'
  } catch {
    return true
  }
}

/**
 * Khung khách (ui-design §4.1–4.3).
 *  - Mobile: header gọn + bottom nav 5 mục (Menu, Yêu thích, Đơn hàng, Tài khoản, Thêm),
 *    thanh giỏ cố định trên bottom nav, Receipt Panel trượt xuống từ trên, chat nổi.
 *  - Desktop: sidebar icon rail (mở rộng được, nhớ trong session) + Receipt Panel bên phải.
 * Điều hướng bắt đầu từ Menu — không có mục Home.
 */
export function CustomerLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const { totalQuantity, totalAmount, isOpen, open, close } = useCart()
  const [expanded, setExpanded] = useState(readSidebarExpanded)
  // Sheet "Thêm" gắn với route đang mở: đổi route thì tự đóng, không cần effect.
  const [morePath, setMorePath] = useState<string | null>(null)
  const moreOpen = morePath === location.pathname
  const [notifOpen, setNotifOpen] = useState(false)
  const [chatChromeHidden, setChatChromeHidden] = useState(false)
  const [customerId, setCustomerId] = useState<number | null>(null)
  const [mustChangePin, setMustChangePin] = useState(false)
  const [authLoaded, setAuthLoaded] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const pinChangeLocked = isPinChangeLocked(mustChangePin, location.pathname)
  const forcePinChange = authLoaded && customerId !== null && pinChangeLocked
  const pathnameRef = useRef(location.pathname)
  pathnameRef.current = location.pathname

  const moreActive = useMemo(() => isMoreRoute(location.pathname), [location.pathname])
  const MoreIcon = CUSTOMER_MORE_ICON
  useNotificationAudioUnlock()
  const isCustomer = authLoaded && customerId !== null
  const isGuest = authLoaded && customerId === null
  const customerPushOptIn = usePushOptIn('customer', isCustomer)
  const guestPushOptIn = usePushOptIn('guest', isGuest)
  const pushOptIn = isCustomer ? customerPushOptIn : guestPushOptIn

  // Theo dõi phiên đăng nhập khách để bật nhắc quyền + realtime thông báo.
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const customer = await getCurrentCustomer()
        if (!cancelled) {
          setCustomerId(customer?.id ?? null)
          setMustChangePin(Boolean(customer?.must_change_pin))
          setAuthLoaded(true)
        }
      } catch {
        if (!cancelled) {
          setCustomerId(null)
          setMustChangePin(false)
          setAuthLoaded(true)
        }
      }
    }
    const onCustomerUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ mustChangePin?: boolean }>).detail
      if (detail && typeof detail.mustChangePin === 'boolean' && !cancelled) {
        setMustChangePin(detail.mustChangePin)
      }
      void load()
    }
    void load()
    const { data } = supabase.auth.onAuthStateChange((event) => {
      // TOKEN_REFRESHED và USER_UPDATED không ảnh hưởng đến trạng thái đăng nhập;
      // gọi load() lúc token đang refresh gây race: getSession() trả rỗng tạm thời
      // → customerId bị reset → flash "phiên hết hạn".
      if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') return
      if (event === 'SIGNED_OUT') {
        if (!cancelled) {
          setCustomerId(null)
          setMustChangePin(false)
          setAuthLoaded(true)
        }
        return
      }
      void load()
    })
    window.addEventListener(CUSTOMER_UPDATED_EVENT, onCustomerUpdated)
    return () => {
      cancelled = true
      data.subscription.unsubscribe()
      window.removeEventListener(CUSTOMER_UPDATED_EVENT, onCustomerUpdated)
    }
  }, [])

  // BR-48/Q-36 A: còn must_change_pin thì khoá mọi màn khách, chỉ mở màn đổi PIN.
  useEffect(() => {
    if (forcePinChange) navigate(CHANGE_PIN_PATH, { replace: true })
  }, [forcePinChange, navigate])

  const refreshUnread = useMemo(
    () => () => {
      if (customerId === null) {
        setUnreadCount(0)
        return
      }
      void fetchUnreadNotificationCount()
        .then((n) => setUnreadCount(n))
        .catch(() => {})
    },
    [customerId],
  )

  useEffect(() => {
    refreshUnread()
  }, [refreshUnread, location.pathname])

  useEffect(() => {
    try {
      sessionStorage.setItem(SIDEBAR_KEY, expanded ? '1' : '0')
    } catch {
      // Bỏ qua nếu trình duyệt chặn sessionStorage.
    }
  }, [expanded])

  // Thông báo in-app + âm thanh cho khách (cả khách vãng lai), không phụ thuộc route đang mở.
  // - Route /chat: chỉ in-app (không âm thanh).
  // - Route khác (tab visible): in-app + âm thanh thông báo.
  // - Tab ẩn/đóng: service worker hiện OS push; ở đây bỏ qua để không trùng.
  // Khách vãng lai chỉ nghe message từ SW (push chat/đơn), không có bảng notifications.
  useEffect(() => {
    if (!authLoaded) return
    let cancelled = false
    let channel: ReturnType<typeof supabase.channel> | null = null
    const activeCustomerId = customerId

    const showNotification = (key: string, title: string, body: string, target: string) => {
      if (document.hidden) return
      const inChat = pathnameRef.current === '/chat'
      showInAppNotification({
        key,
        title,
        body,
        sound: !inChat,
        dedupeMs: key.startsWith('notification-') ? 60_000 : 4000,
        onClick: () => navigate(target),
      })
    }

    const unsubSw = subscribeServiceWorkerPush((payload) => {
      if (payload.url && /^\/admin(\/|$)/.test(payload.url)) return
      const key = payload.tag
        || (payload.notification_id ? `notification-${payload.notification_id}` : `push-${Date.now()}`)
      showNotification(
        key,
        payload.title || notificationTitle(payload.type),
        payload.body || 'Bạn có thông báo mới.',
        payload.url || customerNotificationTarget(payload.type),
      )
    })

    if (activeCustomerId !== null) {
      void (async () => {
        try {
          await ensureConversation()
          if (cancelled) return
          channel = supabase
            .channel(`customer-notifications-${activeCustomerId}`)
            .on(
              'postgres_changes',
              { event: 'INSERT', schema: 'public', table: 'notifications', filter: `customer_id=eq.${activeCustomerId}` },
              (payload) => {
                const row = payload.new as Notification
                if (row.read_at === null) setUnreadCount((count) => count + 1)
                showNotification(
                  `notification-${row.id}`,
                  notificationTitle(row.type),
                  row.body,
                  customerNotificationTarget(row.type, row.order_id),
                )
              },
            )
            .subscribe()
        } catch {
          // Bỏ qua; không chặn render.
        }
      })()
    }

    return () => {
      cancelled = true
      unsubSw()
      if (channel) void supabase.removeChannel(channel)
    }
  }, [authLoaded, customerId, navigate])

  // Reset ẩn header/bottom-nav khi rời trang chat.
  useEffect(() => {
    if (location.pathname !== '/chat') setChatChromeHidden(false)
  }, [location.pathname])

  // Lắng nghe tín hiệu cuộn từ C12Chat để ẩn/hiện header + bottom-nav (mobile).
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ hidden?: boolean }>).detail
      setChatChromeHidden(Boolean(detail?.hidden))
    }
    window.addEventListener('chat-chrome', handler)
    return () => window.removeEventListener('chat-chrome', handler)
  }, [])

  const shellClass = cn(
    'app-shell app-shell--customer',
    expanded && 'app-shell--expanded',
    chatChromeHidden && 'app-shell--chat-chrome-hidden',
  )

  return (
    <div className={shellClass}>
      <header className="app-shell__header customer-header">
        <NavLink to="/menu" className="customer-header__brand" aria-label="Như Ngọc Hồ — Menu">
          <span className="customer-header__brand-text">Như Ngọc Hồ</span>
          <span className="customer-header__logo-sub">Đặt món online</span>
        </NavLink>

        <div className="customer-header__actions">
          <button
            type="button"
            className="icon-button"
            aria-label="Thông báo"
            aria-haspopup="dialog"
            aria-expanded={notifOpen}
            onClick={() => setNotifOpen(true)}
          >
            <Bell />
            {unreadCount > 0 ? (
              <span className="icon-button__badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
            ) : null}
          </button>
          <button
            type="button"
            className="icon-button customer-cart-trigger"
            aria-label={isOpen ? 'Đóng hóa đơn' : `Mở giỏ hàng, ${totalQuantity} món, tạm tính ${formatVnd(totalAmount)}`}
            onClick={isOpen ? close : open}
          >
            <ShoppingBag aria-hidden="true" />
            {totalQuantity > 0 ? (
              <span className="icon-button__badge">{totalQuantity}</span>
            ) : null}
            <span className="customer-cart-trigger__summary">
              <span>{totalQuantity} món</span>
              <strong>{formatVnd(totalAmount)}</strong>
            </span>
          </button>
          <NavLink to="/account" className="icon-button" aria-label="Tài khoản">
            <UserRound aria-hidden="true" />
          </NavLink>
        </div>
      </header>

      <div className="app-shell__body">
        <nav className="app-shell__sidebar side-nav" aria-label="Điều hướng khách">
          {CUSTOMER_SIDEBAR_NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  isActive ? 'side-nav__item active' : 'side-nav__item'
                }
                title={item.label}
              >
                <Icon aria-hidden="true" />
                <span className="side-nav__label">{item.label}</span>
              </NavLink>
            )
          })}

          <div className="side-nav__footer">
            <button
              type="button"
              className="side-nav__item"
              onClick={() => setExpanded((value) => !value)}
              aria-label={expanded ? 'Thu gọn điều hướng' : 'Mở rộng điều hướng'}
              aria-pressed={expanded}
            >
              {expanded ? <PanelLeftClose aria-hidden="true" /> : <PanelLeftOpen aria-hidden="true" />}
              <span className="side-nav__label">Thu gọn</span>
            </button>
          </div>
        </nav>

        <main className="app-shell__main">
          {forcePinChange ? (
            <div className="customer-empty-state" role="status" aria-live="polite">
              <strong>Đang chuyển tới trang đổi mã PIN…</strong>
            </div>
          ) : (
            <Outlet />
          )}
        </main>
      </div>

      {/* Bottom navigation 5 mục (mobile). */}
      <nav className="app-shell__bottom-nav" aria-label="Điều hướng dưới">
        {CUSTOMER_PRIMARY_NAV.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                isActive ? 'bottom-nav__item active' : 'bottom-nav__item'
              }
            >
              <Icon aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          )
        })}
        <button
          type="button"
          className={moreActive ? 'bottom-nav__item active' : 'bottom-nav__item'}
          onClick={() => setMorePath(location.pathname)}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
        >
          <MoreIcon aria-hidden="true" />
          <span>Thêm</span>
        </button>
      </nav>

      {/* Sheet "Thêm" cho các trang phụ trên mobile. */}
      {moreOpen ? (
        <div
          className="sheet-overlay"
          role="presentation"
          onClick={() => setMorePath(null)}
        >
          <div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Thêm"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sheet__header">
              <h2 className="sheet__title">Thêm</h2>
              <button
                type="button"
                className="sheet__close"
                onClick={() => setMorePath(null)}
                aria-label="Đóng"
              >
                ×
              </button>
            </div>
            <div className="more-sheet__grid">
              {CUSTOMER_MORE_NAV.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className="more-sheet__link"
                    onClick={() => setMorePath(null)}
                  >
                    <Icon aria-hidden="true" />
                    {item.label}
                  </NavLink>
                )
              })}
            </div>
          </div>
        </div>
      ) : null}

      <button
        type="button"
        className="chat-fab"
        aria-label="Chat với quán"
        onClick={() => navigate('/chat')}
      >
        <MessageSquareText />
      </button>

      <ReceiptPanel open={isOpen} onClose={close} />
      <NotificationPanel
        open={notifOpen}
        onClose={() => {
          setNotifOpen(false)
          refreshUnread()
        }}
        onChanged={refreshUnread}
      />
      <PushOptInPrompt
        open={pushOptIn.open}
        busy={pushOptIn.busy}
        message={pushOptIn.message}
        onEnable={() => void pushOptIn.enable()}
        onDismiss={pushOptIn.dismiss}
        audience={isCustomer ? 'customer' : 'guest'}
      />
    </div>
  )
}
