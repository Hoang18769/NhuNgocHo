import { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { ScreenState } from '@/components/ScreenState'
import { AdminAccountMenu } from '@/components/admin/AdminAccountMenu'
import { AdminErrorBoundary } from '@/components/admin/AdminErrorBoundary'
import { AdminChromeContext } from '@/components/admin/nav'
import { useDialogKeyboard } from '@/features/admin/useDialogKeyboard'
import {
  ADMIN_BOTTOM_NAV,
  ADMIN_MORE,
  ADMIN_MORE_NAV,
  ADMIN_NAV_ITEMS,
  adminPageTitle,
} from './adminRoutes'
import { getCurrentAdmin, signOutAdmin, type CurrentAdmin } from '@/data/auth'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'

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
  const [titleSlot, setTitleSlot] = useState<HTMLElement | null>(null)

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

  // PWA: dùng manifest riêng cho admin (start_url=/admin) để cài đặt PWA admin.
  useEffect(() => {
    const link = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null
    const prev = link?.getAttribute('href') ?? '/manifest.webmanifest'
    if (link) link.setAttribute('href', '/manifest-admin.webmanifest')
    return () => {
      if (link) link.setAttribute('href', prev)
    }
  }, [])

  // Thông báo global cho admin: hoạt động trên mọi route (không chỉ /admin/chat).
  // Khi đang ở màn chat, A10Chat xử lý riêng để tránh trùng.
  useEffect(() => {
    if (!ready) return
    const autoSub = async () => {
      const m = await import('@/data/push')
      if (await m.isAdminPushSubscribed()) return
      await m.subscribeAdminPush()
    }
    if ('Notification' in window && Notification.permission === 'default') {
      void Notification.requestPermission().then((p) => {
        if (p === 'granted') void autoSub()
      })
    } else if ('Notification' in window && Notification.permission === 'granted') {
      void autoSub()
    }

    const lastNotified = new Map<number, number>()
    // Coalesce nhiều tin nhắn mới trong cùng hội thoại thành 1 toast.
    const pending = new Map<number, { count: number; latest: string; timer: ReturnType<typeof setTimeout> | null }>()
    const channels: ReturnType<typeof supabase.channel>[] = []

    const routeTag = location.pathname.replace(/\W/g, '_')
    const msgChannel = supabase
      .channel(`admin-global-messages-${routeTag}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const msg = payload.new as { id: number; conversation_id: number; sender: string; body: string }
        if (msg.sender !== 'customer') return
        const convId = msg.conversation_id
        const activeConv = (window as unknown as { __adminActiveConvId?: number | null }).__adminActiveConvId
        if (activeConv === convId && !document.hidden) return
        const now = Date.now()
        const last = lastNotified.get(convId) ?? 0
        if (now - last < 2000 && pending.has(convId)) {
          // Đang trong cửa sổ coalesce → chỉ cập nhật.
          const entry = pending.get(convId)!
          entry.count += 1
          entry.latest = msg.body
          return
        }
        // Bắt đầu cửa sổ mới.
        const entry = { count: 1, latest: msg.body, timer: null as ReturnType<typeof setTimeout> | null }
        pending.set(convId, entry)
        const flush = () => {
          const e = pending.get(convId)
          if (!e) return
          pending.delete(convId)
          lastNotified.set(convId, Date.now())
          const desc = e.count > 1
            ? `${e.count} tin nhắn mới · ${e.latest.slice(0, 60)}`
            : `Khách: ${e.latest.slice(0, 80)}`
          toast.custom((t) => (
            <div
              onClick={() => { navigate(`/admin/chat?c=${convId}`); toast.dismiss(t) }}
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
              <div style={{ fontWeight: 700, marginBottom: 2 }}>Tin nhắn mới</div>
              <div style={{ fontSize: 13, opacity: 0.85 }}>{desc}</div>
            </div>
          ), { id: 'admin-new-message', duration: 5000 })
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('Tin nhắn mới', { body: e.latest.slice(0, 100), icon: '/icons/icon.svg', tag: `chat-${convId}` })
          }
        }
        entry.timer = setTimeout(flush, 1200)
      })
      .subscribe()
    channels.push(msgChannel)

    const convChannel = supabase
      .channel(`admin-global-conversations-${routeTag}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversations' }, (payload) => {
        const conv = payload.new as { id: number; customer_id: number | null }
        const desc = conv.customer_id ? `Khách #${conv.customer_id}` : 'Vãng lai'
        toast.custom((t) => (
          <div onClick={() => { navigate('/admin/chat'); toast.dismiss(t) }} style={{ background:'var(--color-surface,#fff)', color:'var(--color-text,#1f1a14)', border:'1px solid var(--color-border,#e5e0d8)', borderRadius:12, padding:'10px 14px', boxShadow:'0 4px 12px rgba(0,0,0,0.12)', cursor:'pointer', minWidth:240, maxWidth:360 }}>
            <div style={{ fontWeight:700, marginBottom:2 }}>Hội thoại mới</div>
            <div style={{ fontSize:13, opacity:0.85 }}>{desc}</div>
          </div>
        ), { id: 'admin-new-conv', duration: 5000 })
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('Hội thoại mới', { body: desc, icon: '/icons/icon.svg' })
        }
      })
      .subscribe()
    channels.push(convChannel)

    // Đơn mới trên route khác dashboard (dashboard đã có listener riêng).
    if (location.pathname !== '/admin') {
      const orderChannel = supabase
        .channel(`admin-global-orders-${routeTag}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' }, (payload) => {
          const order = payload.new as { id: number; status: string }
          if (order.status !== 'new' && order.status !== 'request') return
          const desc = `Đơn #${order.id}`
          toast.custom((t) => (
            <div onClick={() => { navigate('/admin'); toast.dismiss(t) }} style={{ background:'var(--color-surface,#fff)', color:'var(--color-text,#1f1a14)', border:'1px solid var(--color-border,#e5e0d8)', borderRadius:12, padding:'10px 14px', boxShadow:'0 4px 12px rgba(0,0,0,0.12)', cursor:'pointer', minWidth:240, maxWidth:360 }}>
              <div style={{ fontWeight:700, marginBottom:2 }}>Đơn mới</div>
              <div style={{ fontSize:13, opacity:0.85 }}>{desc}</div>
            </div>
          ), { id: 'admin-new-order', duration: 5000 })
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('Đơn mới', { body: desc, icon: '/icons/icon.svg' })
          }
        })
        .subscribe()
      channels.push(orderChannel)
    }

    return () => {
      channels.forEach((ch) => { void supabase.removeChannel(ch) })
    }
  }, [ready, location.pathname, navigate])

  // (Fallback polling đã bỏ để tránh trùng thông báo với realtime.)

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
      titleSlot,
    }),
    [location.pathname, title, actionsSlot, filtersSlot, titleSlot],
  )

  const drawerRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  useDialogKeyboard({
    open: drawerVisible,
    onClose: () => setDrawerOpen(false),
    containerRef: drawerRef,
    initialFocusRef: closeButtonRef,
  })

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
                  <h1 id="admin-page-title" className="admin-page-header__title">
                    <span ref={setTitleSlot} className="admin-title-slot" />
                    <span className="admin-title-fallback">{title}</span>
                  </h1>
                  <span className="admin-toolbar__spacer" />
                  <AdminAccountMenu
                    displayName={admin?.displayName ?? null}
                    onSignOut={onSignOut}
                  />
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
          <div
            ref={drawerRef}
            className="admin-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Thêm"
          >
            <div className="admin-nav-drawer__head">
              <span className="admin-brand">Thêm</span>
              <button
                ref={closeButtonRef}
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
