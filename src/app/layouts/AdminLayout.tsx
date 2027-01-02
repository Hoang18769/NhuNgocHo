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
import {
  getCurrentAdmin,
  restoreAdminNativeSession,
  signOutAdmin,
  syncAdminSessionToNative,
  type CurrentAdmin,
} from '@/data/auth'
import { getAdminNativeBridge } from '@/lib/adminApp'
import { supabase } from '@/lib/supabase'
import { adminNotificationTarget, notificationTitle } from '@/lib/notificationText'
import {
  showInAppNotification,
  subscribeServiceWorkerPush,
  useNotificationAudioUnlock,
} from '@/features/notificationCenter'
import { PushOptInPrompt, usePushOptIn } from '@/features/PushOptIn'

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
  // Mobile /admin/chat: ẩn bottom-nav khi cuộn xuống, hiện lại khi cuộn lên.
  const [chatNavHidden, setChatNavHidden] = useState(false)
  const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null)
  const [filtersSlot, setFiltersSlot] = useState<HTMLElement | null>(null)
  const [titleSlot, setTitleSlot] = useState<HTMLElement | null>(null)

  const drawerVisible = drawerOpen && drawerPath === location.pathname
  const title = adminPageTitle(location.pathname)
  const ready = state === 'success' && admin !== null
  const MoreIcon = ADMIN_MORE.icon
  const pathnameRef = useRef(location.pathname)
  pathnameRef.current = location.pathname
  useNotificationAudioUnlock()
  const pushOptIn = usePushOptIn('admin', ready)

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

  // APK quản trị: đồng bộ phiên đăng nhập sang dịch vụ thông báo nền và nhận
  // lại token native đã tự làm mới sau khi app quay lại foreground (D-72).
  useEffect(() => {
    if (!ready) return
    const bridge = getAdminNativeBridge()
    if (!bridge || typeof bridge.setSession !== 'function') return
    let cancelled = false
    const sync = async () => {
      await restoreAdminNativeSession()
      if (cancelled) return
      await syncAdminSessionToNative()
    }
    void sync()
    const onResume = () => {
      if (!document.hidden) void sync()
    }
    window.addEventListener('focus', onResume)
    window.addEventListener('nhungocho-native-resume', onResume)
    document.addEventListener('visibilitychange', onResume)
    const { data } = supabase.auth.onAuthStateChange((event) => {
      // Không xoá phiên native ở đây: SIGNED_OUT có thể chỉ do refresh token
      // cũ của web thất bại, còn phiên native (đã xoay vòng) vẫn hợp lệ.
      // Đăng xuất chủ động đã xoá native trong `signOutAdmin`.
      if (event === 'SIGNED_OUT') return
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
        setTimeout(() => {
          if (!cancelled) void sync()
        }, 0)
      }
    })
    return () => {
      cancelled = true
      window.removeEventListener('focus', onResume)
      window.removeEventListener('nhungocho-native-resume', onResume)
      document.removeEventListener('visibilitychange', onResume)
      data.subscription.unsubscribe()
    }
  }, [ready])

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

  // Thông báo in-app + âm thanh cho quán trên mọi route, không dựng lại kênh
  // khi đổi route (dùng pathnameRef để biết đang ở chat hay không).
  // - Route /admin/chat: chỉ in-app (không âm thanh).
  // - Route khác (tab visible): in-app + âm thanh thông báo.
  // - Tab ẩn/đóng: service worker hiện OS push; ở đây bỏ qua để không trùng.
  useEffect(() => {
    if (!ready) return
    const timers = new Set<ReturnType<typeof setTimeout>>()
    const pending = new Map<number, { count: number; latest: string; timer: ReturnType<typeof setTimeout> }>()
    const channels: ReturnType<typeof supabase.channel>[] = []

    const notify = (
      key: string,
      title: string,
      body: string,
      target: string,
    ) => {
      if (document.hidden) return
      const inChat = pathnameRef.current === '/admin/chat'
      showInAppNotification({
        key,
        title,
        body,
        sound: !inChat,
        dedupeMs: key.startsWith('chat-') ? 4000 : 60_000,
        onClick: () => navigate(target),
      })
    }

    const unsubSw = subscribeServiceWorkerPush((payload) => {
      if (!payload.url || !/^\/admin(\/|$)/.test(payload.url)) return
      const key = payload.tag || `admin-push-${payload.notification_id ?? Date.now()}`
      notify(
        key,
        payload.title || notificationTitle(payload.type),
        payload.body || 'Bạn có thông báo mới.',
        payload.url,
      )
    })

    const msgChannel = supabase
      .channel('admin-global-messages')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const msg = payload.new as { id: number; conversation_id: number; sender: string; body: string }
        if (msg.sender !== 'customer') return
        const convId = msg.conversation_id
        const activeConv = (window as unknown as { __adminActiveConvId?: number | null }).__adminActiveConvId
        if (pathnameRef.current === '/admin/chat' && activeConv === convId && !document.hidden) return
        if (document.hidden) return
        const existing = pending.get(convId)
        if (existing) {
          existing.count += 1
          existing.latest = msg.body
          clearTimeout(existing.timer)
          timers.delete(existing.timer)
        }
        const entry = existing ?? { count: 1, latest: msg.body, timer: setTimeout(() => {}, 0) }
        entry.timer = setTimeout(() => {
          pending.delete(convId)
          timers.delete(entry.timer)
          const desc = entry.count > 1
            ? `${entry.count} tin nhắn mới · ${entry.latest.slice(0, 60)}`
            : `Khách: ${entry.latest.slice(0, 80)}`
          notify(`chat-${convId}`, 'Tin nhắn mới', desc, adminNotificationTarget('message', convId))
        }, 1200)
        timers.add(entry.timer)
        pending.set(convId, entry)
      })
      .subscribe()
    channels.push(msgChannel)

    const convChannel = supabase
      .channel('admin-global-conversations')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversations' }, (payload) => {
        const conv = payload.new as { id: number; customer_id: number | null }
        const desc = conv.customer_id ? `Khách #${conv.customer_id}` : 'Vãng lai'
        notify(`conversation-${conv.id}`, 'Hội thoại mới', desc, adminNotificationTarget('conversation'))
      })
      .subscribe()
    channels.push(convChannel)

    const orderChannel = supabase
      .channel('admin-global-orders')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' }, (payload) => {
        const order = payload.new as { id: number; status: string; code?: string }
        if (order.status !== 'new' && order.status !== 'request') return
        const code = order.code ?? String(order.id)
        notify(`order-${order.id}`, 'Đơn mới', `Đơn #${code} vừa được đặt.`, adminNotificationTarget('order'))
      })
      .subscribe()
    channels.push(orderChannel)

    const eventChannel = supabase
      .channel('admin-global-order-events')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'order_events' }, (payload) => {
        const ev = payload.new as { order_id: number; event: string; data?: { reminder_count?: number } | null }
        if (ev.event === 'proposal_accepted') {
          notify(`proposal-${ev.order_id}`, 'Khách đồng ý đề xuất', `Đơn #${ev.order_id} đã đồng ý đề xuất.`, adminNotificationTarget('proposal', ev.order_id))
        } else if (ev.event === 'proposal_rejected') {
          notify(`proposal-${ev.order_id}`, 'Khách từ chối đề xuất', `Đơn #${ev.order_id} đã từ chối đề xuất và bị huỷ.`, adminNotificationTarget('proposal', ev.order_id))
        } else if (ev.event === 'reminder_sent') {
          const count = ev.data?.reminder_count ?? Date.now()
          notify(`reminder-${ev.order_id}-${count}`, 'Nhắc đơn chưa duyệt', `Đơn #${ev.order_id} vẫn chưa được duyệt.`, adminNotificationTarget('order'))
        }
      })
      .subscribe()
    channels.push(eventChannel)

    return () => {
      unsubSw()
      for (const timer of timers) clearTimeout(timer)
      channels.forEach((ch) => { void supabase.removeChannel(ch) })
    }
  }, [ready, navigate])

  // (Fallback polling đã bỏ để tránh trùng thông báo với realtime.)

  // Reset ẩn navbar khi rời trang chat.
  useEffect(() => {
    if (location.pathname !== '/admin/chat') setChatNavHidden(false)
  }, [location.pathname])

  // Lắng nghe tín hiệu cuộn từ A10Chat để ẩn/hiện bottom-nav (mobile).
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ hidden?: boolean }>).detail
      setChatNavHidden(Boolean(detail?.hidden))
    }
    window.addEventListener('admin-chat-nav', handler)
    return () => window.removeEventListener('admin-chat-nav', handler)
  }, [])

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
          chatNavHidden && 'app-shell--admin-chat-nav-hidden',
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

        {/* Bottom navigation quản trị (mobile): 5 mục, “Bấm đơn” ở giữa. */}
        <nav className="app-shell__bottom-nav" aria-label="Điều hướng quản trị dưới">
          {ADMIN_BOTTOM_NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'bottom-nav__item',
                    isActive && 'active',
                    item.accent && 'bottom-nav__item--accent',
                  )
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

        <PushOptInPrompt
          open={pushOptIn.open}
          busy={pushOptIn.busy}
          message={pushOptIn.message}
          onEnable={() => void pushOptIn.enable()}
          onDismiss={pushOptIn.dismiss}
          audience="admin"
        />
      </div>
    </AdminChromeContext.Provider>
  )
}
