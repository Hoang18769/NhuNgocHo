import { useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  User,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { ScreenState } from '@/components/ScreenState'
import { AdminErrorBoundary } from '@/components/admin/AdminErrorBoundary'
import { AdminChromeContext } from '@/components/admin/nav'
import {
  ADMIN_BOTTOM_NAV,
  ADMIN_MORE,
  ADMIN_MORE_NAV,
  ADMIN_NAV_ITEMS,
  adminPageTitle,
} from './adminRoutes'
import { getCurrentAdmin, signOutAdmin, type CurrentAdmin } from '@/data/auth'

const SIDEBAR_KEY = 'nhungocho.adminSidebarExpanded'

function readSidebarExpanded(): boolean {
  try {
    return sessionStorage.getItem(SIDEBAR_KEY) !== '0'
  } catch {
    return true
  }
}

/**
 * Khung quản trị (ui-design §4.2–4.3).
 *  - Desktop: sidebar trái (icon rail, mở rộng được, nhớ trong session) + top bar
 *    có tên trang bên trái, account menu bên phải.
 *  - Mobile: header một dòng + bottom nav 4 mục (Đơn, Món, Chat, Thêm);
 *    "Thêm" mở drawer cho các mục còn lại.
 * Heading do layout quyết định; màn hình chỉ góp nút hành động và bộ lọc.
 */
export function AdminLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const [admin, setAdmin] = useState<CurrentAdmin | null>(null)
  const [state, setState] = useState<'loading' | 'error' | 'success'>('loading')
  const [reloadKey, setReloadKey] = useState(0)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [expanded, setExpanded] = useState(readSidebarExpanded)
  const [drawerPath, setDrawerPath] = useState(location.pathname)
  const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null)
  const [filtersSlot, setFiltersSlot] = useState<HTMLElement | null>(null)

  const drawerVisible = drawerOpen && drawerPath === location.pathname
  const title = adminPageTitle(location.pathname)
  const ready = state === 'success' && admin !== null
  const MoreIcon = ADMIN_MORE.icon

  useEffect(() => {
    let cancelled = false
    getCurrentAdmin()
      .then((current) => {
        if (cancelled) return
        if (!current) {
          navigate('/admin/login', { replace: true })
          return
        }
        setAdmin(current)
        setState('success')
      })
      .catch(() => {
        if (!cancelled) setState('error')
      })
    return () => {
      cancelled = true
    }
  }, [navigate, reloadKey])

  useEffect(() => {
    try {
      sessionStorage.setItem(SIDEBAR_KEY, expanded ? '1' : '0')
    } catch {
      // Bỏ qua nếu trình duyệt chặn sessionStorage.
    }
  }, [expanded])

  const chrome = useMemo(
    () => ({
      openNav: () => {
        if (window.matchMedia('(min-width: 768px)').matches) {
          setExpanded((value) => !value)
        } else {
          setDrawerPath(location.pathname)
          setDrawerOpen(true)
        }
      },
      title,
      actionsSlot,
      filtersSlot,
    }),
    [location.pathname, title, actionsSlot, filtersSlot],
  )

  useEffect(() => {
    if (!drawerVisible) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawerVisible])

  async function onSignOut() {
    await signOutAdmin()
    setAdmin(null)
    navigate('/admin/login', { replace: true })
  }

  return (
    <AdminChromeContext.Provider value={chrome}>
      <div
        className={cn(
          'app-shell app-shell--admin app-shell--no-header',
          expanded && 'app-shell--expanded',
        )}
      >
        {drawerVisible ? (
          <div
            className="admin-nav-overlay"
            role="presentation"
            onClick={() => setDrawerOpen(false)}
          />
        ) : null}

        <div className="app-shell__body">
          <nav className="app-shell__sidebar side-nav" aria-label="Điều hướng quản lý">
            <NavLink to="/admin" className="admin-brand">
              Như Ngọc Hồ
            </NavLink>

            <div className="side-nav">
              {ADMIN_NAV_ITEMS.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    title={item.label}
                    className={({ isActive }) =>
                      isActive ? 'side-nav__item active' : 'side-nav__item'
                    }
                  >
                    <Icon aria-hidden="true" />
                    <span className="side-nav__label">{item.label}</span>
                  </NavLink>
                )
              })}
            </div>

            <div className="side-nav__footer">
              <button
                type="button"
                className="side-nav__item"
                onClick={() => setExpanded((value) => !value)}
                aria-label={expanded ? 'Thu gọn điều hướng' : 'Mở rộng điều hướng'}
                aria-pressed={expanded}
              >
                {expanded ? (
                  <PanelLeftClose aria-hidden="true" />
                ) : (
                  <PanelLeftOpen aria-hidden="true" />
                )}
                <span className="side-nav__label">Thu gọn</span>
              </button>
              <button
                type="button"
                className="side-nav__item"
                onClick={() => void onSignOut()}
              >
                <LogOut aria-hidden="true" />
                <span className="side-nav__label">Đăng xuất</span>
              </button>
            </div>
          </nav>

          <main className="app-shell__main">
            {/* Khối đầu trang dính: header một dòng + thanh công cụ (action và
             * bộ lọc của màn). Gói chung một khối sticky để toolbar cao bao
             * nhiêu cũng dính đúng, không cần hard-code chiều cao header.
             * Header theo ui-design §4.3: một dòng gọn, chỉ tiêu đề + điều
             * hướng + thông báo + tài khoản. */}
            <div className="admin-page-topbar">
              <header className="admin-page-header">
                <div className="admin-page-header__row">
                  <button
                    type="button"
                    className="icon-button admin-nav-toggle"
                    onClick={chrome.openNav}
                    aria-label="Mở thanh điều hướng"
                    aria-expanded={drawerVisible}
                  >
                    <PanelLeftOpen aria-hidden="true" />
                  </button>
                  <h1 id="admin-page-title" className="admin-page-header__title">{title}</h1>
                  <span className="admin-toolbar__spacer" />
                  <NavLink to="/admin/chat" className="icon-button" aria-label="Thông báo chat">
                    <Bell />
                  </NavLink>
                  <NavLink
                    to="/admin/login"
                    className="icon-button"
                    aria-label="Tài khoản quản trị"
                  >
                    <User />
                  </NavLink>
                </div>
              </header>

              {/* Action + bộ lọc/sắp xếp của màn. Luôn hiện: dính cùng header. */}
              <div className="admin-page-toolbar">
                <div className="admin-page-header__actions" ref={setActionsSlot} />
                <div className="admin-page-header__filters" ref={setFiltersSlot} />
              </div>
            </div>

            {ready ? (
              <AdminErrorBoundary key={location.pathname}>
                <Outlet />
              </AdminErrorBoundary>
            ) : (
              <ScreenState
                state={state === 'error' ? 'error' : 'loading'}
                loadingLabel="Đang kiểm tra đăng nhập…"
                errorMessage="Không kiểm tra được đăng nhập."
                onRetry={() => {
                  setState('loading')
                  setReloadKey((key) => key + 1)
                }}
              />
            )}
          </main>
        </div>

        {/* Bottom navigation quản trị (mobile): 4 mục. */}
        <nav className="app-shell__bottom-nav" aria-label="Điều hướng quản trị dưới">
          {ADMIN_BOTTOM_NAV.map((item) => {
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
            className="bottom-nav__item"
            onClick={() => {
              setDrawerPath(location.pathname)
              setDrawerOpen(true)
            }}
            aria-haspopup="dialog"
            aria-expanded={drawerVisible}
          >
            <MoreIcon aria-hidden="true" />
            <span>{ADMIN_MORE.label}</span>
          </button>
        </nav>

        {/* Drawer "Thêm" (mobile) cho các mục quản trị còn lại. */}
        {drawerVisible ? (
          <div className="admin-nav-drawer" role="dialog" aria-modal="true" aria-label="Thêm">
            <div className="admin-nav-drawer__head">
              <span className="admin-brand">Thêm</span>
              <button
                type="button"
                className="icon-button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Đóng"
              >
                <X />
              </button>
            </div>
            <nav className="side-nav">
              {ADMIN_MORE_NAV.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setDrawerOpen(false)}
                    className={({ isActive }) =>
                      isActive ? 'side-nav__item active' : 'side-nav__item'
                    }
                  >
                    <Icon aria-hidden="true" />
                    <span className="side-nav__label">{item.label}</span>
                  </NavLink>
                )
              })}
              <button type="button" className="side-nav__item" onClick={() => void onSignOut()}>
                <LogOut aria-hidden="true" />
                <span className="side-nav__label">Đăng xuất</span>
              </button>
            </nav>
          </div>
        ) : null}
      </div>
    </AdminChromeContext.Provider>
  )
}
