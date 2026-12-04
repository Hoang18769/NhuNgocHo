import { NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import {
  Bell,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShoppingBag,
  UserRound,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatVnd } from '@/lib/money'
import { ReceiptPanel } from '@/features/ReceiptPanel'
import { NotificationPanel } from '@/features/NotificationPanel'
import { useCart } from '@/features/cart'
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
  const [searchParams, setSearchParams] = useSearchParams()
  const { totalQuantity, totalAmount, isOpen, open, close } = useCart()
  const searchQuery = searchParams.get('q') ?? ''
  const isMenu = location.pathname === '/menu' || location.pathname.startsWith('/menu/')

  function updateSearchQuery(value: string) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      if (value) next.set('q', value)
      else next.delete('q')
      return next
    }, { replace: true })
  }
  const [expanded, setExpanded] = useState(readSidebarExpanded)
  // Sheet "Thêm" gắn với route đang mở: đổi route thì tự đóng, không cần effect.
  const [morePath, setMorePath] = useState<string | null>(null)
  const moreOpen = morePath === location.pathname
  const [notifOpen, setNotifOpen] = useState(false)

  const moreActive = useMemo(() => isMoreRoute(location.pathname), [location.pathname])
  const MoreIcon = CUSTOMER_MORE_ICON

  useEffect(() => {
    try {
      sessionStorage.setItem(SIDEBAR_KEY, expanded ? '1' : '0')
    } catch {
      // Bỏ qua nếu trình duyệt chặn sessionStorage.
    }
  }, [expanded])

  const shellClass = cn(
    'app-shell app-shell--customer',
    expanded && 'app-shell--expanded',
  )

  return (
    <div className={shellClass}>
      <header className="app-shell__header customer-header">
        <NavLink to="/menu" className="customer-header__brand" aria-label="Như Ngọc Hồ — Menu">
          <span className="customer-header__brand-text">Như Ngọc Hồ</span>
          <span className="customer-header__logo-sub">Đặt món online</span>
        </NavLink>

        {isMenu ? (
          <label className="customer-header__search">
            <span className="sr-only">Tìm món trên toàn menu</span>
            <span className="customer-header__search-icon" aria-hidden="true"><Search /></span>
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => updateSearchQuery(event.target.value)}
              placeholder="Tìm món trên toàn menu"
              aria-label="Tìm món trên toàn menu"
            />
          </label>
        ) : null}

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
