import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useSearchParams } from 'react-router-dom'
import { ShoppingBag } from 'lucide-react'
import { CartProvider, useCart } from '@/data/cart'
import { CartReceiptPanel } from '@/features/CartReceiptPanel'
import { formatVnd } from '@/lib/money'
import {
  Bell,
  Ellipsis,
  Search,
  Heart,
  MessageCircle,
  MessageSquareText,
  Settings,
  ClipboardList,
  UserRound,
  UtensilsCrossed,
  X,
} from 'lucide-react'

const PRIMARY_LINKS = [
  { to: '/menu', label: 'Menu', icon: UtensilsCrossed },
  { to: '/favorites', label: 'Yêu thích', icon: Heart },
  { to: '/orders', label: 'Đơn hàng', icon: ClipboardList },
  { to: '/account', label: 'Tài khoản', icon: UserRound },
] as const

const MORE_LINKS = [
  { to: '/settings', label: 'Cài đặt', icon: Settings },
  { to: '/feedback', label: 'Góp ý', icon: MessageSquareText },
] as const

function menuSearchPath(pathname: string) {
  return pathname === '/menu' || pathname.startsWith('/menu/')
}

function CustomerLayoutContent() {
  const { count, subtotal, setReceiptOpen } = useCart()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const [moreOpen, setMoreOpen] = useState(false)
  const moreDialogRef = useRef<HTMLDialogElement>(null)
  const searchQuery = searchParams.get('q') ?? ''
  const isMenu = menuSearchPath(location.pathname)

  useEffect(() => {
    const dialog = moreDialogRef.current
    if (!dialog) return
    if (moreOpen && !dialog.open) dialog.showModal()
    if (!moreOpen && dialog.open) dialog.close()
  }, [moreOpen])

  function updateSearchQuery(value: string) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      if (value) next.set('q', value)
      else next.delete('q')
      return next
    }, { replace: true })
  }

  function closeMore() {
    setMoreOpen(false)
  }

  return (
    <div className="app-shell app-shell--customer">
      <header className="app-shell__header customer-header">
        <NavLink to="/" className="customer-header__logo" aria-label="Trang chủ Như Ngọc Hồ">
          <span className="customer-header__logo-text">Như Ngọc Hồ</span>
          <span className="customer-header__logo-sub">Đặt món online</span>
        </NavLink>

        {isMenu && (
          <label className="customer-header__search">
            <span className="sr-only">Tìm món trên toàn menu</span>
            <span className="customer-header__search-icon" aria-hidden="true"><Search /></span>
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => updateSearchQuery(event.target.value)}
              placeholder="Tìm món trên toàn menu"
            />
          </label>
        )}

        <div className="customer-header__actions">
          <button type="button" className="customer-icon-link customer-cart-trigger" aria-label={`Mở giỏ hàng, ${count} món, tạm tính ${formatVnd(subtotal)}`} onClick={() => setReceiptOpen(true)}>
            <ShoppingBag aria-hidden="true" />
            {count > 0 && <span className="customer-cart-trigger__count">{count}</span>}
          </button>
          <NavLink to="/notifications" className="customer-icon-link" aria-label="Thông báo">
            <Bell aria-hidden="true" />
          </NavLink>
          <NavLink to="/account" className="customer-icon-link" aria-label="Tài khoản">
            <UserRound aria-hidden="true" />
          </NavLink>
        </div>
      </header>

      <div className="app-shell__body">
        <aside className="app-shell__sidebar customer-sidebar" aria-label="Điều hướng khách hàng">
          <p className="customer-sidebar__heading">Khám phá</p>
          <nav aria-label="Điều hướng chính">
            <ul className="customer-sidebar__list">
              {PRIMARY_LINKS.map(({ to, label, icon: Icon }) => (
                <li key={to}>
                  <NavLink to={to} className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
                    <Icon aria-hidden="true" />
                    <span>{label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <p className="customer-sidebar__heading customer-sidebar__heading--secondary">Hỗ trợ</p>
          <nav aria-label="Cài đặt và hỗ trợ">
            <ul className="customer-sidebar__list">
              {MORE_LINKS.map(({ to, label, icon: Icon }) => (
                <li key={to}>
                  <NavLink to={to} className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
                    <Icon aria-hidden="true" />
                    <span>{label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        <main className="app-shell__main">
          <Outlet />
        </main>
      </div>

      <nav className="app-shell__bottom-bar customer-bottom-bar" aria-label="Điều hướng nhanh">
        {PRIMARY_LINKS.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/menu'} className={({ isActive }) => `customer-bottom-link${isActive ? ' active' : ''}`}>
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
        <button
          type="button"
          className={`customer-bottom-link${moreOpen ? ' active' : ''}`}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen(true)}
        >
          <Ellipsis aria-hidden="true" />
          <span>Thêm</span>
        </button>
      </nav>

      {location.pathname !== '/checkout' && (
        <NavLink className="customer-chat-fab" to="/chat" aria-label="Mở trò chuyện với quán">
          <MessageCircle aria-hidden="true" />
        </NavLink>
      )}

      <dialog
        ref={moreDialogRef}
        className="customer-more-dialog"
        aria-labelledby="customer-more-title"
        onCancel={(event) => {
          event.preventDefault()
          closeMore()
        }}
        onClose={closeMore}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeMore()
        }}
      >
        <section className="customer-more-sheet">
          <header className="customer-more-sheet__header">
            <h2 id="customer-more-title">Thêm lựa chọn</h2>
            <button type="button" className="customer-icon-link" aria-label="Đóng menu" onClick={closeMore}>
              <X aria-hidden="true" />
            </button>
          </header>
          <nav aria-label="Mục khác">
            {MORE_LINKS.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className="customer-more-sheet__link" onClick={closeMore}>
                <Icon aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </section>
      </dialog>
      <CartReceiptPanel />
    </div>
  )
}

export function CustomerLayout() {
  return (
    <CartProvider>
      <CustomerLayoutContent />
    </CartProvider>
  )
}
