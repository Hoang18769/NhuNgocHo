import { NavLink, Outlet } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'

const NAV_ITEMS = [
  { to: '/menu', label: 'Menu' },
  { to: '/account', label: 'Tài khoản' },
  { to: '/orders', label: 'Đơn của tôi' },
  { to: '/favorites', label: 'Yêu thích' },
  { to: '/feedback', label: 'Góp ý' },
] as const

/**
 * Khung khách: header sticky, sidebar ở ≥768px, thanh giỏ hàng cố định dưới.
 * Toàn bộ nội dung header ẩn khi vuốt xuống, hiện khi vuốt lên/đầu trang.
 */
export function CustomerLayout() {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 0)
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <div className="app-shell app-shell--customer">
      {!scrolled && (
        <header className="app-shell__header customer-header">
          <NavLink to="/" className="customer-header__logo" aria-label="Trang chủ">
            <span className="customer-header__logo-text">NHƯ NGỌC HỒ</span>
            <span className="customer-header__logo-sub">· ĐẶT MÓN ONLINE</span>
          </NavLink>

          <nav aria-label="Điều hướng khách" className="customer-header__nav">
            <NavLink to="/menu">Menu</NavLink>
            <NavLink to="/orders">Đơn hàng</NavLink>
          </nav>

          <NavLink to="/menu" className="customer-header__cta">
            Đặt món
          </NavLink>
        </header>
      )}

      <div className="app-shell__body">
        <nav className="app-shell__sidebar" aria-label="Mục của khách">
          <ul>
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} className="sidebar-link">
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <main className="app-shell__main">
          <Outlet />
        </main>
      </div>

      <div className="app-shell__bottom-bar customer-bottom-bar">
        <Button asChild className="w-full">
          <NavLink to="/menu">Xem menu</NavLink>
        </Button>
      </div>
    </div>
  )
}
