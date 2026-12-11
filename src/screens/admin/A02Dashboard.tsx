import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { friendlyDataError } from '@/lib/errors'
import { notifyError, notifySuccess } from '@/lib/notify'
import { Link } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import {
  DEFAULT_FILTER,
  fetchPrepBoard,
  matchesFilter,
  sortOrders,
  splitPrep,
} from '@/data/orderQueue'
import type { PrepRow, QueueFilter, QueueSort } from '@/data/orderQueue'
import {
  REQUEST_REASON_LABELS,
  STATUS_LABELS,
  TYPE_LABELS,
  adminAddEta,
  adminApproveRequest,
  adminCancelOrder,
  adminCompleteOrder,
  adminMarkReady,
  fetchOrderQueue,
  fetchRecentOrders,
} from '@/data/orders'
import type { OrderWithItems } from '@/data/orders'
import { formatTime } from '@/lib/datetime'
import { formatVnd } from '@/lib/money'
import { playNewOrderSound, useRealtime, useWakeLock } from '@/features/admin/useAdminRealtime'
import { isOverdue, nextReminderAt } from '@/features/admin/reminders'

type View = 'queue' | 'prep' | 'recent'

// (Tabs removed; /admin shows queue only. Prep is side content; recent moved to stats.)

const STATUS_OPTIONS = [
  { value: 'all', label: 'Tất cả trạng thái' },
  { value: 'new', label: 'Đã nhận' },
  { value: 'request', label: 'Chờ duyệt' },
] as const

const TYPE_OPTIONS = [
  { value: 'all', label: 'Tất cả loại' },
  { value: 'pickup_now', label: 'Lấy ngay' },
  { value: 'pickup_scheduled', label: 'Hẹn giờ' },
  { value: 'delivery', label: 'Giao đi' },
  { value: 'dine_in', label: 'Tại quán' },
] as const

const SORT_OPTIONS = [
  { value: 'urgency', label: 'Mức khẩn' },
  { value: 'created', label: 'Giờ tạo' },
  { value: 'ready', label: 'Giờ nhận' },
  { value: 'deadline', label: 'Hạn duyệt' },
] as const

/** A-02 — Dashboard: hàng đợi, danh sách chuẩn bị, vận hành (/admin). */
export function A02Dashboard() {
  const view: View = 'queue'
  const [filter, setFilter] = useState<QueueFilter>(DEFAULT_FILTER)
  const [sort, setSort] = useState<QueueSort>('urgency')
  const [state, setState] = useState<'loading' | 'error' | 'empty' | 'success'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [orders, setOrders] = useState<OrderWithItems[]>([])
  const [prep, setPrep] = useState<PrepRow[]>([])
  const [reloadKey, setReloadKey] = useState(0)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [soundOn, setSoundOn] = useState(true)

  const knownIds = useRef<Set<number>>(new Set())
  const firstLoad = useRef(true)
  const lastRemindedAt = useRef<number | null>(null)
  const reminderTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const { status: realtimeStatus } = useRealtime({
    onChange: () => setReloadKey((key) => key + 1),
  })
  const wakeLock = useWakeLock()

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        if (view === 'prep') {
          const rows = await fetchPrepBoard()
          if (cancelled) return
          setPrep(rows)
          setState(rows.length === 0 ? 'empty' : 'success')
          return
        }
        const data = view === 'recent' ? await fetchRecentOrders() : await fetchOrderQueue(['new', 'request'])
        if (view === 'queue') {
          fetchPrepBoard().then((rows) => { if (!cancelled) setPrep(rows) }).catch(() => {})
        }
        if (cancelled) return

        // FR-30: reo khi có đơn mới, không reo ở lần tải đầu.
        const incoming = data.filter((order) => !knownIds.current.has(order.id))
        for (const order of data) knownIds.current.add(order.id)
        if (!firstLoad.current && soundOn && incoming.length > 0) playNewOrderSound()
        firstLoad.current = false

        setOrders(data)
        setState(data.length === 0 ? 'empty' : 'success')
      } catch (err) {
        if (cancelled) return
        setState('error')
        setError(friendlyDataError(err))
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [view, reloadKey, soundOn])

  // (FR-28 pause toggle moved to A-08 settings.)

  // FR-30/FR-45: nhắc quán mỗi 10 phút khi còn request chưa duyệt.
  useEffect(() => {
    if (reminderTimer.current) {
      clearTimeout(reminderTimer.current)
      reminderTimer.current = null
    }
    const remindable = orders.map((o) => ({
      status: o.status,
      awaiting_customer: o.awaiting_customer,
      request_expires_at: o.request_expires_at,
    }))
    const next = nextReminderAt(remindable, lastRemindedAt.current)
    if (next === null) return
    const delay = Math.max(0, next - Date.now())
    reminderTimer.current = setTimeout(() => {
      if (soundOn) playNewOrderSound()
      lastRemindedAt.current = Date.now()
      setReloadKey((key) => key + 1)
    }, delay)
    return () => {
      if (reminderTimer.current) {
        clearTimeout(reminderTimer.current)
        reminderTimer.current = null
      }
    }
  }, [orders, soundOn])

  const run = useCallback(async (orderId: number, action: () => Promise<void>) => {
    setActionError(null)
    setBusyId(orderId)
    try {
      await action()
      notifySuccess('Đã xử lý đơn.')
      setReloadKey((key) => key + 1)
    } catch (err) {
      const msg = friendlyDataError(err)
      setActionError(msg)
      notifyError(msg)
    } finally {
      setBusyId(null)
    }
  }, [])

  const visibleOrders = useMemo(
    () => sortOrders(orders.filter((order) => matchesFilter(order, filter)), sort),
    [orders, filter, sort],
  )

  const grouped = useMemo(() => splitPrep(visibleOrders), [visibleOrders])

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader>
        <input
          className="admin-input"
          type="search"
          placeholder="Tìm mã đơn, tên khách, SĐT"
          aria-label="Tìm đơn"
          value={filter.search}
          onChange={(event) => setFilter((prev) => ({ ...prev, search: event.target.value }))}
        />
        <button
          type="button"
          className="icon-button"
          aria-label="Bật/tắt âm báo"
          aria-pressed={soundOn}
          onClick={() => setSoundOn((value) => !value)}
        >
          {soundOn ? '🔔' : '🔕'}
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label="Tải lại"
          onClick={() => setReloadKey((key) => key + 1)}
        >
          <RefreshCw aria-hidden="true" />
        </button>
        <span
          title={
            realtimeStatus === 'live'
              ? 'Đang kết nối trực tiếp' + (wakeLock.active ? ' · Màn hình luôn sáng' : '')
              : realtimeStatus === 'lost'
                ? 'Mất kết nối — làm mới mỗi 15 giây' + (wakeLock.active ? ' · Màn hình luôn sáng' : '')
                : 'Đang kết nối…' + (wakeLock.active ? ' · Màn hình luôn sáng' : '')
          }
          style={{
            fontSize: '14px',
            color: realtimeStatus === 'live' ? 'var(--color-success)' : realtimeStatus === 'lost' ? 'var(--color-danger)' : 'var(--color-text-muted)',
            cursor: 'default',
          }}
        >
          {realtimeStatus === 'live' ? '●' : realtimeStatus === 'lost' ? '⚠' : '○'}
        </span>
        <select
          className="admin-select"
          aria-label="Lọc trạng thái"
          value={filter.status}
          onChange={(event) =>
            setFilter((prev) => ({ ...prev, status: event.target.value as QueueFilter['status'] }))
          }
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <select
          className="admin-select"
          aria-label="Lọc loại đơn"
          value={filter.type}
          onChange={(event) =>
            setFilter((prev) => ({ ...prev, type: event.target.value as QueueFilter['type'] }))
          }
        >
          {TYPE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <select
          className="admin-select"
          aria-label="Sắp xếp"
          value={sort}
          onChange={(event) => setSort(event.target.value as QueueSort)}
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              Sắp: {option.label}
            </option>
          ))}
        </select>
        {/* Thông tin "đã báo chuyển khoản" đã có trong thẻ đơn (badge). */}
      </AdminPageHeader>

      {!wakeLock.active && wakeLock.error ? (
        <p className="admin-field__hint" style={{ margin: 0 }}>
          {wakeLock.error}
        </p>
      ) : null}

      {actionError ? <p className="admin-error">{actionError}</p> : null}

      <ScreenState
        state={state}
        errorMessage={error ?? 'Không tải được đơn.'}
        onRetry={() => setReloadKey((key) => key + 1)}
        emptyTitle="Không có đơn khớp bộ lọc"
        emptyDescription="Đơn mới sẽ tự hiện khi khách đặt."
      >
        <div className="admin-queue-layout">
          <QueueList
            orders={grouped.readyToPrepare.concat(grouped.rest)}
            busyId={busyId}
            run={run}
          />
          <aside className="admin-prep-side" aria-label="Món tiếp theo">
            <p className="admin-subheading">Món tiếp theo</p>
            {prep.length > 0 ? (
              <ul className="admin-prep-side__list">
                {prep.slice(0, 12).map((row) => (
                  <li key={row.order_item_id} className="admin-prep-side__item">
                    <span className="admin-prep-side__code">#{row.order_code}</span>
                    <span>{row.quantity} × {row.product_name}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="admin-prep-side__empty">Chưa có món nào chờ làm</div>
            )}
          </aside>
        </div>
      </ScreenState>
    </section>
  )
}

function QueueList({
  orders,
  busyId,
  run,
}: {
  orders: OrderWithItems[]
  busyId: number | null
  run: (orderId: number, action: () => Promise<void>) => Promise<void>
}) {
  const newOrders = orders.filter((order) => order.status === 'new')
  const requests = orders.filter((order) => order.status === 'request')
  const others = orders.filter((order) => order.status !== 'new' && order.status !== 'request')

  return (
    <div className="admin-list">
      {newOrders.length > 0 ? (
        <>
          <p className="admin-subheading">Mới ({newOrders.length})</p>
          {newOrders.map((order) => (
            <OrderCard key={order.id} order={order} busyId={busyId} run={run} />
          ))}
        </>
      ) : null}

      {requests.length > 0 ? (
        <>
          <p className="admin-subheading">Yêu cầu chờ duyệt ({requests.length})</p>
          {requests.map((order) => (
            <OrderCard key={order.id} order={order} busyId={busyId} run={run} />
          ))}
        </>
      ) : null}

      {others.length > 0
        ? others.map((order) => (
            <OrderCard key={order.id} order={order} busyId={busyId} run={run} />
          ))
        : null}
    </div>
  )
}

function OrderCard({
  order,
  busyId,
  run,
}: {
  order: OrderWithItems
  busyId: number | null
  run: (orderId: number, action: () => Promise<void>) => Promise<void>
}) {
  const busy = busyId === order.id
  const claimed = order.payment_status === 'claimed'

  return (
    <div
      className={`admin-panel admin-order-card${order.cancel_requested_at ? ' admin-panel--cancel-request' : ''}`}
      onClick={() => {
        // Bấm vào đơn để xem chi tiết; bỏ qua khi bấm nút.
      }}
    >
      <div className="admin-order-card__row">
        <div className="admin-order-card__info">
          <div className="admin-toolbar" style={{ gap: '6px' }}>
            <Link className="admin-row__title" to={`/admin/orders/${order.id}`}>
              #{order.code}
            </Link>
            <span className="admin-badge admin-badge--readonly">{STATUS_LABELS[order.status]}</span>
            <span className="admin-field__hint">{TYPE_LABELS[order.type]}</span>
            {claimed ? <span className="admin-badge admin-badge--editable">Đã báo chuyển</span> : null}
            {order.cancel_requested_at ? <span className="admin-badge admin-badge--readonly">Xin huỷ{order.cancel_request_late ? ' muộn' : ''}</span> : null}
            {order.status === 'request' && isOverdue({ request_expires_at: order.request_expires_at }) ? <span className="admin-badge admin-badge--editable">Quá hạn</span> : null}
            {order.needs_attention ? <span className="admin-badge" style={{ background: '#dc2626', color: '#fff' }}>⚠ Cần chú ý</span> : null}
          </div>

          <div className="admin-row__meta">
            {order.contact_name ?? 'Khách'} · {order.contact_phone ?? '—'}
            {order.request_reasons.length > 0
              ? ` · ${order.request_reasons.map((reason) => REQUEST_REASON_LABELS[reason] ?? reason).join(', ')}`
              : ''}
          </div>

          <div className="admin-order-card__items">
            {order.items.map((item) => (
              <div key={item.id} className="admin-order-card__item">
                <span className="admin-order-card__item-name">{item.quantity} × {item.product_name}</span>
                <span className="admin-order-card__item-price">{formatVnd(item.line_total)}</span>
              </div>
            ))}
          </div>

          {order.note ? <div className="admin-row__meta">Ghi chú: {order.note}</div> : null}
          {order.internal_note ? <div className="admin-row__meta" style={{ color: '#dc2626' }}>Nội bộ: {order.internal_note}</div> : null}

          <div className="admin-order-card__totals">
            <span className="admin-field__hint">
              {order.payment_method === 'momo' ? 'MoMo' : 'Tiền mặt'} · Nhận {formatTime(order.scheduled_for ?? order.estimated_ready_at)}
            </span>
            <strong className="admin-order-card__total">{formatVnd(order.total)}</strong>
          </div>
        </div>

        <div className="admin-order-card__actions">
          {order.status === 'request' ? (
            <>
              <button
                type="button"
                className="button button--primary button--sm"
                disabled={busy}
                onClick={() => void run(order.id, () => adminApproveRequest(order.id))}
              >
                Chấp nhận
              </button>
              <Link className="button button--secondary button--sm" to={`/admin/orders/${order.id}`}>
                Báo phí/Từ chối
              </Link>
            </>
          ) : null}

          {order.status === 'new' ? (
            <>
              <button
                type="button"
                className="button button--secondary button--sm"
                disabled={busy}
                onClick={() => void run(order.id, () => adminAddEta(order.id, 30))}
              >
                +30 phút
              </button>
              <button
                type="button"
                className="button button--secondary button--sm"
                disabled={busy || Boolean(order.ready_at)}
                onClick={() => void run(order.id, () => adminMarkReady(order.id))}
              >
                {order.ready_at ? 'Đã xong' : 'Xong món'}
              </button>
              <button
                type="button"
                className="button button--primary button--sm"
                disabled={busy}
                onClick={() => void run(order.id, () => adminCompleteOrder(order.id, true))}
              >
                Hoàn tất
              </button>
              <button
                type="button"
                className="button button--ghost button--sm"
                disabled={busy}
                onClick={() => {
                  const reason = window.prompt('Lý do huỷ đơn:')
                  if (reason?.trim()) {
                    void run(order.id, () => adminCancelOrder(order.id, reason.trim()))
                  }
                }}
              >
                Huỷ
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
