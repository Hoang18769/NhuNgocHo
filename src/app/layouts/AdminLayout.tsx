import { useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ScreenState } from '@/components/ScreenState'
import { AdminErrorBoundary } from '@/components/admin/AdminErrorBoundary'
import { AdminChromeContext } from '@/components/admin/nav'
import { ADMIN_NAV_ITEMS, adminPageTitle } from './adminRoutes'
import { getCurrentAdmin, signOutAdmin, type CurrentAdmin } from '@/data/auth'

/**
 * Khung admin: MỘT khung duy nhất cho mọi trạng thái (đang kiểm tra đăng nhập,
 * lỗi, thành công) nên heading và sidebar không bao giờ đổi vị trí.
 * Heading do layout quyết định; màn hình chỉ góp nút hành động và bộ lọc.
 */
export function AdminLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const [admin, setAdmin] = useState<CurrentAdmin | null>(null)
  const [state, setState] = useState<'loading' | 'error' | 'success'>('loading')
  const [reloadKey, setReloadKey] = useState(0)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [drawerPath, setDrawerPath] = useState(location.pathname)
  const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null)
  const [filtersSlot, setFiltersSlot] = useState<HTMLElement | null>(null)
  // Đổi route thì coi như drawer đã đóng (suy ra lúc render, không setState trong effect).
  const drawerVisible = drawerOpen && drawerPath === location.pathname
  const title = adminPageTitle(location.pathname)
  const ready = state === 'success' && admin !== null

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

  const chrome = useMemo(
    () => ({
      openNav: () => {
        if (window.matchMedia('(min-width: 768px)').matches) {
          setCollapsed(false)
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

  // Esc đóng drawer.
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
        className={
          collapsed
            ? 'app-shell app-shell--admin app-shell--no-header app-shell--collapsed'
            : 'app-shell app-shell--admin app-shell--no-header'
        }
      >
        {drawerVisible ? (
          <div
            className="admin-nav-overlay"
            role="presentation"
            onClick={() => setDrawerOpen(false)}
          />
        ) : null}

        <div className="app-shell__body">
          <nav
            className={
              drawerVisible
                ? 'app-shell__sidebar admin-nav admin-nav--open'
                : 'app-shell__sidebar admin-nav'
            }
            aria-label="Điều hướng quản lý"
          >
            <div className="admin-nav__head">
              <NavLink to="/admin" className="admin-header__brand">
                Quản lý quán
              </NavLink>
              {admin ? (
                <>
                  {/* <span className="admin-field__hint">{admin.displayName ?? 'Quản trị'}</span> */}
                  <button type="button" className="button button--secondary" onClick={onSignOut}>
                    Đăng xuất
                  </button>
                </>
              ) : (
                <span className="admin-field__hint">Đang kiểm tra…</span>
              )}
            </div>

            <ul className="admin-nav__list">
              {ADMIN_NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      isActive ? 'admin-nav__link admin-nav__link--active' : 'admin-nav__link'
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <main className="app-shell__main">
            <header className="admin-page-header">
              <div className="admin-page-header__row">
                <button
                  type="button"
                  className="button button--secondary admin-nav-toggle"
                  onClick={chrome.openNav}
                  aria-label="Mở thanh điều hướng"
                  aria-expanded={drawerVisible}
                >
                  ☰
                </button>
                <h1 className="admin-page-header__title">{title}</h1>
                <span className="admin-toolbar__spacer" />
                <div className="admin-page-header__actions" ref={setActionsSlot} />
              </div>
              <div className="admin-page-header__filters" ref={setFiltersSlot} />
            </header>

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
      </div>
    </AdminChromeContext.Provider>
  )
}
