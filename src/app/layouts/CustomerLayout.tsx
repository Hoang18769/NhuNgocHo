import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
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
import { toast } from 'sonner'
import { getCurrentCustomer } from '@/data/customerAuth'
import { ensureConversation } from '@/data/customerActivity'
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

  const moreActive = useMemo(() => isMoreRoute(location.pathname), [location.pathname])
  const MoreIcon = CUSTOMER_MORE_ICON

  useEffect(() => {
    try {
      sessionStorage.setItem(SIDEBAR_KEY, expanded ? '1' : '0')
    } catch {
      // Bỏ qua nếu trình duyệt chặn sessionStorage.
    }
  }, [expanded])

  // Thông báo global cho khách: hoạt động trên mọi route (không chỉ /chat).
  useEffect(() => {
    const autoSub = async () => {
      const m = await import('@/data/push')
      if (await m.isPushSubscribed()) return
      await m.subscribePush()
    }
    if ('Notification' in window && Notification.permission === 'default') {
      void Notification.requestPermission().then((p) => {
        if (p === 'granted') void autoSub()
      })
    } else if ('Notification' in window && Notification.permission === 'granted') {
      void autoSub()
    }
    let cancelled = false
    let channel: ReturnType<typeof supabase.channel> | null = null
    let pendingCustomer: { count: number; latest: string; timer: ReturnType<typeof setTimeout> | null } | null = null
    void (async () => {
      try {
        const customer = await getCurrentCustomer()
        if (cancelled || !customer) return
        const conv = await ensureConversation()
        if (cancelled) return
        const convId = conv.id
        channel = supabase
          .channel(`customer-global-chat-${convId}`)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${convId}` }, (payload) => {
            const row = payload.new as { id: number; sender: string; body: string }
            if (row.sender !== 'staff') return
            const onChatVisible = location.pathname === '/chat' && !document.hidden
            if (onChatVisible) return
            // Coalesce: gom nhiều tin nhắn mới thành 1 toast.
            if (!pendingCustomer) {
              pendingCustomer = { count: 0, latest: '', timer: null }
            }
            pendingCustomer.count += 1
            pendingCustomer.latest = row.body
            if (pendingCustomer.timer) clearTimeout(pendingCustomer.timer)
            pendingCustomer.timer = setTimeout(() => {
              const e = pendingCustomer
              if (!e) return
              const desc = e.count > 1
                ? `${e.count} tin nhắn mới · ${e.latest.slice(0, 60)}`
                : e.latest.slice(0, 80)
              toast.custom((t) => (
                <div
                  onClick={() => { navigate('/chat'); toast.dismiss(t) }}
                  style={{
                    background: 'var(--color-surface, #fff)',
                    color: 'var(--color-text, #1f1a14)',
                    border: '1px solid var(--color-border, #e5e0d8)',
                    borderRadius: '12px',
                    padding: '10px 14px',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
                    cursor: 'pointer',
                    minWidth: '240px',
                    maxWidth: '360px',
                  }}
                >
                  <div style={{ fontWeight: 700, marginBottom: 2 }}>Quán trả lời</div>
                  <div style={{ fontSize: 13, opacity: 0.85 }}>{desc}</div>
                </div>
              ), { id: 'customer-new-message', duration: 5000 })
              if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
                new Notification('Quán trả lời', { body: e.latest.slice(0, 100), icon: '/icons/icon.svg' })
              }
              pendingCustomer = null
            }, 1200)
          })
          .subscribe()
      } catch {
        // Bỏ qua; không chặn render.
      }
    })()
    return () => {
      cancelled = true
      if (channel) void supabase.removeChannel(channel)
    }
  }, [location.pathname, navigate])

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
          <Outlet />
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
      <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
    </div>
  )
}
