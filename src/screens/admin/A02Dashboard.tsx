import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { friendlyDataError } from '@/lib/errors'
import { notifyError, notifyInfo, notifySuccess } from '@/lib/notify'
import { Link, useNavigate } from 'react-router-dom'
import { MessageSquareText, Printer, RefreshCw, TriangleAlert, X } from 'lucide-react'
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
  adminConfirmPayment,
  adminMarkMessengerHandoff,
  adminMarkReady,
  adminProposeAdjustment,
  adminRejectRequest,
  adminResolveCancelRequest,
  adminSetNeedsAttention,
  fetchOrder,
  fetchOrderQueue,
  fetchRecentOrders,
} from '@/data/orders'
import type { OrderDetail, OrderWithItems } from '@/data/orders'
import { formatDateTime, formatTime } from '@/lib/datetime'
import { formatVnd } from '@/lib/money'
import { paymentMethodLabel } from '@/lib/payment'
import type { BillTemplate } from '@/lib/billTemplate'
import { PRINT_APPS, parsePrintApp, type PrintAppKey } from '@/lib/printSettings'
import { vibrateDevice } from '@/lib/adminApp'
import { computePrintPickerPlacement } from './printPickerLayout'
import { useRealtime, useWakeLock } from '@/features/admin/useAdminRealtime'
import { isOrderOverdue, isOverdue } from '@/features/admin/reminders'
import { useDialogKeyboard } from '@/features/admin/useDialogKeyboard'
import { printOrderBill } from '@/features/admin/billShare'
import { useBillTemplate } from '@/features/admin/useBillTemplate'

type View = 'queue' | 'prep' | 'recent'
type PrintPickerTarget = PrintAppKey | 'chat' | 'cancel' | null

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
  const [now, setNow] = useState(() => Date.now())
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [prepOpen, setPrepOpen] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const filterDialogRef = useRef<HTMLDivElement>(null)
  const prepDialogRef = useRef<HTMLDivElement>(null)
  useDialogKeyboard({
    open: filterOpen,
    onClose: () => setFilterOpen(false),
    containerRef: filterDialogRef,
  })
  useDialogKeyboard({
    open: prepOpen,
    onClose: () => setPrepOpen(false),
    containerRef: prepDialogRef,
  })


  const { status: realtimeStatus } = useRealtime({
    onChange: () => setReloadKey((key) => key + 1),
  })

  // Cập nhật mốc thời gian mỗi phút để badge "Quá hạn" tự hiện dù không reload.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const wakeLock = useWakeLock()
  const { templateRef } = useBillTemplate()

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
  }, [view, reloadKey])

  // (FR-28 pause toggle moved to A-08 settings.)
  // FR-30/FR-45: nhắc request mỗi 10 phút do job_expire_requests (DB) gửi push
  // + AdminLayout nhận order_events reminder_sent để hiện in-app, tránh trùng.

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
        <div className="admin-toolbar-rows">
          <div className="admin-toolbar-row admin-toolbar-row--1">
            <input
              className="admin-input admin-search"
              type="search"
              placeholder="Tìm mã đơn, tên khách, SĐT"
              aria-label="Tìm đơn"
              value={filter.search}
              onChange={(event) => setFilter((prev) => ({ ...prev, search: event.target.value }))}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && filter.search) {
                  event.preventDefault()
                  setFilter((prev) => ({ ...prev, search: '' }))
                }
              }}
            />
            <span
              className="admin-realtime-dot"
              title={
                realtimeStatus === 'live'
                  ? 'Đang kết nối trực tiếp' + (wakeLock.active ? ' · Màn hình luôn sáng' : '')
                  : realtimeStatus === 'lost'
                    ? 'Mất kết nối — làm mới mỗi 15 giây' + (wakeLock.active ? ' · Màn hình luôn sáng' : '')
                    : 'Đang kết nối…' + (wakeLock.active ? ' · Màn hình luôn sáng' : '')
              }
              style={{
                color: realtimeStatus === 'live' ? 'var(--color-success)' : realtimeStatus === 'lost' ? 'var(--color-danger)' : 'var(--color-text-muted)',
              }}
            >
              {realtimeStatus === 'live' ? '●' : realtimeStatus === 'lost' ? '⚠' : '○'}
            </span>
            {realtimeStatus !== 'live' ? (
              <button
                type="button"
                className="icon-button"
                aria-label="Tải lại"
                onClick={() => setReloadKey((key) => key + 1)}
              >
                <RefreshCw aria-hidden="true" />
              </button>
            ) : null}
            <button
              type="button"
              className="icon-button"
              aria-label="Bộ lọc"
              onClick={() => setFilterOpen((v) => !v)}
            >
              ▾
            </button>
            <button
              type="button"
              className="button button--secondary button--sm"
              onClick={() => setPrepOpen(true)}
            >
              Món tiếp theo
            </button>
          </div>
        </div>
        {/* Thông tin "đã báo chuyển khoản" đã có trong thẻ đơn (badge). */}
      </AdminPageHeader>

      {filterOpen ? (
        <div
          className="admin-prep-modal__backdrop"
          role="presentation"
          onClick={() => setFilterOpen(false)}
        >
          <div
            ref={filterDialogRef}
            className="admin-prep-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Bộ lọc"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="admin-prep-modal__head">
              <p className="admin-subheading" style={{ margin: 0 }}>Bộ lọc</p>
              <button
                type="button"
                className="icon-button"
                aria-label="Đóng"
                onClick={() => setFilterOpen(false)}
              >
                ✕
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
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
            </div>
          </div>
        </div>
      ) : null}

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
            templateRef={templateRef}
            now={now}
          />
        </div>

        {prepOpen ? (
          <div
            className="admin-prep-modal__backdrop"
            role="presentation"
            onClick={() => setPrepOpen(false)}
          >
            <div
              ref={prepDialogRef}
              className="admin-prep-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Món tiếp theo"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="admin-prep-modal__head">
                <p className="admin-subheading" style={{ margin: 0 }}>Món tiếp theo</p>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Đóng"
                  onClick={() => setPrepOpen(false)}
                >
                  ✕
                </button>
              </div>
              {prep.length > 0 ? (
                <ul className="admin-prep-side__list">
                  {prep.slice(0, 20).map((row) => (
                    <li key={row.order_item_id} className="admin-prep-side__item">
                      <span className="admin-prep-side__code">#{row.order_code}</span>
                      <span>{row.quantity} × {row.product_name}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="admin-prep-side__empty">Chưa có món nào chờ làm</div>
              )}
            </div>
          </div>
        ) : null}
      </ScreenState>
    </section>
  )
}

function QueueList({
  orders,
  busyId,
  run,
  templateRef,
  now,
}: {
  orders: OrderWithItems[]
  busyId: number | null
  run: (orderId: number, action: () => Promise<void>) => Promise<void>
  templateRef: { current: BillTemplate }
  now: number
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
            <OrderCard key={order.id} order={order} busyId={busyId} run={run} templateRef={templateRef} now={now} />
          ))}
        </>
      ) : null}

      {requests.length > 0 ? (
        <>
          <p className="admin-subheading">Yêu cầu chờ duyệt ({requests.length})</p>
          {requests.map((order) => (
            <OrderCard key={order.id} order={order} busyId={busyId} run={run} templateRef={templateRef} now={now} />
          ))}
        </>
      ) : null}

      {others.length > 0
        ? others.map((order) => (
            <OrderCard key={order.id} order={order} busyId={busyId} run={run} templateRef={templateRef} now={now} />
          ))
        : null}
    </div>
  )
}

function OrderCard({
  order,
  busyId,
  run,
  templateRef,
  now,
}: {
  order: OrderWithItems
  busyId: number | null
  run: (orderId: number, action: () => Promise<void>) => Promise<void>
  templateRef: { current: BillTemplate }
  now: number
}) {
  const navigate = useNavigate()
  const busy = busyId === order.id
  const claimed = order.payment_status === 'claimed'
  const [proposeOpen, setProposeOpen] = useState(false)
  const [feeInput, setFeeInput] = useState(String(order.delivery_fee ?? 0))
  const [adjustInput, setAdjustInput] = useState(String(order.adjustment_amount ?? 0))
  const [proposeNote, setProposeNote] = useState(order.adjustment_note ?? '')
  const [printedAt, setPrintedAt] = useState<string | null>(order.printed_at ?? null)
  const [printing, setPrinting] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerTarget, setPickerTarget] = useState<PrintPickerTarget>(null)
  const [pickerOrigin, setPickerOrigin] = useState<{ x: number; y: number } | null>(null)
  const [pickerViewport, setPickerViewport] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }))
  const pressTimerRef = useRef<number | null>(null)
  const pressStartRef = useRef<{ x: number; y: number } | null>(null)
  const pickerOpenRef = useRef(false)
  const pickerTargetRef = useRef<PrintPickerTarget>(null)
  const printOrderRef = useRef<OrderDetail | null>(null)
  const printingRef = useRef(false)
  // Đồng bộ khi đơn reload (reloadKey) thay đổi.
  useEffect(() => {
    setFeeInput(String(order.delivery_fee ?? 0))
    setAdjustInput(String(order.adjustment_amount ?? 0))
    setProposeNote(order.adjustment_note ?? '')
    printOrderRef.current = null
  }, [order.id, order.updated_at])

  useEffect(() => {
    setPrintedAt(order.printed_at ?? null)
  }, [order.id, order.printed_at])

  const clearPress = useCallback(() => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current)
      pressTimerRef.current = null
    }
    pressStartRef.current = null
  }, [])

  useEffect(() => () => clearPress(), [clearPress])

  const loadPrintOrder = useCallback(async () => {
    const cached = printOrderRef.current
    if (cached) return cached
    const detail = await fetchOrder(order.id)
    printOrderRef.current = detail
    return detail
  }, [order.id])

  const printWithApp = useCallback(async (appKey: PrintAppKey) => {
    if (printingRef.current) return
    printingRef.current = true
    setPrinting(true)
    try {
      const detail = await loadPrintOrder()
      const result = await printOrderBill(detail, templateRef.current, {
        printMode: 'auto',
        printApp: appKey,
      })
      if (result.printedAt) {
        setPrintedAt(result.printedAt)
        printOrderRef.current = { ...detail, printed_at: result.printedAt }
      }
    } catch (err) {
      notifyError(friendlyDataError(err))
    } finally {
      printingRef.current = false
      setPrinting(false)
    }
  }, [loadPrintOrder, templateRef])

  useEffect(() => {
    if (!pickerOpen) return
    function targetAt(x: number, y: number): PrintPickerTarget {
      const el = typeof document.elementFromPoint === 'function'
        ? (document.elementFromPoint(x, y) as HTMLElement | null)
        : null
      const appEl = el?.closest?.('[data-print-app]') as HTMLElement | null
      if (appEl) return parsePrintApp(appEl.dataset.printApp)
      if (el?.closest?.('[data-print-chat]')) return 'chat'
      if (el?.closest?.('[data-print-cancel]')) return 'cancel'
      return null
    }
    function handleMove(event: PointerEvent) {
      const target = targetAt(event.clientX, event.clientY)
      if (pickerTargetRef.current === target) return
      pickerTargetRef.current = target
      setPickerTarget(target)
      if (target) vibrateDevice(8)
    }
    function finish(event: PointerEvent, cancelled: boolean) {
      const target = cancelled ? null : targetAt(event.clientX, event.clientY)
      pickerOpenRef.current = false
      pickerTargetRef.current = null
      setPickerOpen(false)
      setPickerTarget(null)
      setPickerOrigin(null)
      if (target === 'cancel') {
        notifyInfo('Đã huỷ.')
        return
      }
      if (target === 'chat') {
        navigate(`/admin/chat?order=${order.id}`)
        return
      }
      if (target) void printWithApp(target)
    }
    const onResize = () => {
      setPickerViewport({ width: window.innerWidth, height: window.innerHeight })
    }
    const onPointerMove = (event: PointerEvent) => handleMove(event)
    const onPointerUp = (event: PointerEvent) => finish(event, false)
    const onPointerCancel = (event: PointerEvent) => finish(event, true)
    const onTouchMove = (event: TouchEvent) => {
      if (event.cancelable) event.preventDefault()
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    document.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
      document.removeEventListener('touchmove', onTouchMove)
    }
  }, [pickerOpen, printWithApp, navigate, order.id])

  function handlePressStart(event: ReactPointerEvent<HTMLDivElement>) {
    if (printingRef.current || pickerOpenRef.current) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const target = event.target as HTMLElement | null
    if (
      target?.closest(
        'button, a, input, textarea, select, label, [role="button"], .admin-order-card__code',
      )
    ) {
      return
    }
    clearPress()
    pressStartRef.current = { x: event.clientX, y: event.clientY }
    pressTimerRef.current = window.setTimeout(() => {
      const origin = pressStartRef.current ?? { x: event.clientX, y: event.clientY }
      pressTimerRef.current = null
      pressStartRef.current = null
      pickerOpenRef.current = true
      pickerTargetRef.current = null
      setPickerOrigin(origin)
      setPickerViewport({ width: window.innerWidth, height: window.innerHeight })
      setPickerOpen(true)
      setPickerTarget(null)
      vibrateDevice(25)
      void loadPrintOrder().catch(() => {})
    }, 500)
  }

  function handlePressMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (pickerOpenRef.current) return
    const start = pressStartRef.current
    if (!start) return
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) clearPress()
  }

  function handlePressEnd() {
    if (pickerOpenRef.current) return
    clearPress()
  }

  const hasCancelRequest = Boolean(order.cancel_requested_at)
  const pickerPlacement =
    pickerOpen && pickerOrigin
      ? computePrintPickerPlacement(
          pickerOrigin.x,
          pickerOrigin.y,
          pickerViewport.width,
          pickerViewport.height,
        )
      : null

  return (
    <>
    <div
      className={`admin-panel admin-order-card${hasCancelRequest ? ' admin-panel--cancel-request' : ''}`}
      onPointerDown={handlePressStart}
      onPointerMove={handlePressMove}
      onPointerUp={handlePressEnd}
      onPointerCancel={handlePressEnd}
      onPointerLeave={clearPress}
      aria-busy={printing || undefined}
      onContextMenu={(event) => {
        const target = event.target as HTMLElement | null
        if (target?.closest('.admin-order-card__code, input, textarea, select')) return
        event.preventDefault()
      }}
    >
      {hasCancelRequest ? (
        <div className="admin-cancel-banner" role="alert">
          ⚠ Khách xin huỷ{order.cancel_request_late ? ' (MUỘN)' : ''} · {order.cancel_request_reason ?? 'không rõ lý do'}
        </div>
      ) : null}

      <div className="admin-order-card__row">
        <div className="admin-order-card__info">
          <div className="admin-toolbar" style={{ gap: '6px' }}>
            <Link className="admin-row__title admin-order-card__code" to={`/admin/orders/${order.id}`}>
              #{order.code}
            </Link>
            <span className="admin-badge admin-badge--readonly">{STATUS_LABELS[order.status]}</span>
            <span className="admin-field__hint">{TYPE_LABELS[order.type]}</span>
            {claimed ? <span className="admin-badge admin-badge--editable">Đã báo chuyển</span> : null}
            {hasCancelRequest ? <span className="admin-badge admin-badge--readonly">Xin huỷ{order.cancel_request_late ? ' muộn' : ''}</span> : null}
            {isOrderOverdue(order, now) ? <span className="admin-badge admin-badge--danger">Quá hạn</span> : null}
            {order.status === 'request' && isOverdue({ request_expires_at: order.request_expires_at }, now) ? <span className="admin-badge admin-badge--editable">Quá hạn duyệt</span> : null}
            {order.status === 'request' && order.awaiting_customer ? <span className="admin-badge admin-badge--readonly">Chờ khách xác nhận</span> : null}
            {order.status === 'request' && order.customer_confirmed_at ? <span className="admin-badge admin-badge--editable">Khách đã đồng ý đề xuất</span> : null}
            {order.needs_attention ? <span className="admin-badge" style={{ background: '#dc2626', color: '#fff' }}>Đơn cần chú ý</span> : null}
            {printedAt ? (
              <span
                className="admin-badge admin-badge--editable"
                title={`Đã in lúc ${formatDateTime(printedAt)}`}
              >
                Đã in
              </span>
            ) : null}
            {printing ? <span className="admin-badge admin-badge--readonly">Đang tạo ảnh in…</span> : null}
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

          {order.needs_attention ? (
            <div className="admin-row__meta" style={{ color: '#dc2626' }}>
              Đơn cần chú ý{order.attention_reason ? `: ${order.attention_reason}` : ''}
            </div>
          ) : null}

          <div className="admin-order-card__totals">
            <span className="admin-field__hint">
              {paymentMethodLabel(order.payment_method)} · Nhận {formatTime(order.scheduled_for ?? order.estimated_ready_at)}
            </span>
            <strong className="admin-order-card__total">{formatVnd(order.total)}</strong>
          </div>
        </div>

        <div className="admin-order-card__actions">
          {/* Yêu cầu huỷ từ khách: xử lý ngay trên dashboard. */}
          {hasCancelRequest ? (
            <>
              <button
                type="button"
                className="button button--primary button--sm"
                disabled={busy}
                onClick={() => {
                  if (!window.confirm('Chấp nhận huỷ đơn này?')) return
                  void run(order.id, () => adminResolveCancelRequest(order.id, true))
                }}
              >
                Chấp nhận huỷ
              </button>
              <button
                type="button"
                className="button button--secondary button--sm"
                disabled={busy}
                onClick={() => void run(order.id, () => adminResolveCancelRequest(order.id, false))}
              >
                Từ chối huỷ
              </button>
            </>
          ) : null}

          {order.status === 'request' ? (
            <>
              <button
                type="button"
                className="button button--primary button--sm"
                disabled={
                  busy ||
                  order.awaiting_customer ||
                  ((order.delivery_fee > 0 || order.adjustment_amount !== 0) &&
                    !order.customer_confirmed_at)
                }
                onClick={() => void run(order.id, () => adminApproveRequest(order.id))}
              >
                Chấp nhận
              </button>
              <button
                type="button"
                className="button button--secondary button--sm"
                disabled={busy}
                onClick={() => setProposeOpen((v) => !v)}
              >
                Báo phí
              </button>
              <button
                type="button"
                className="button button--ghost button--sm"
                disabled={busy}
                onClick={() => {
                  const reason = window.prompt('Lý do từ chối:')
                  if (reason?.trim()) {
                    void run(order.id, () => adminRejectRequest(order.id, reason.trim()))
                  }
                }}
              >
                Từ chối
              </button>
              {!hasCancelRequest ? (
                <button
                  type="button"
                  className="button button--danger button--sm"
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
              ) : null}
            </>
          ) : null}

          {proposeOpen && order.status === 'request' ? (
            <div className="admin-sticky-note admin-sticky-note--form" style={{ width: '100%' }}>
              <div className="admin-field">
                <label className="admin-field__label">Phí ship (đ)</label>
                <input
                  className="admin-input"
                  inputMode="numeric"
                  value={feeInput}
                  onChange={(event) => setFeeInput(event.target.value)}
                />
              </div>
              <div className="admin-field">
                <label className="admin-field__label">Điều chỉnh (đ)</label>
                <input
                  className="admin-input"
                  inputMode="numeric"
                  value={adjustInput}
                  onChange={(event) => setAdjustInput(event.target.value)}
                />
              </div>
              <div className="admin-field">
                <label className="admin-field__label">Ghi chú gửi khách</label>
                <input
                  className="admin-input"
                  value={proposeNote}
                  onChange={(event) => setProposeNote(event.target.value)}
                />
              </div>
              <div className="admin-actions" style={{ marginTop: '0.25rem' }}>
                <button
                  type="button"
                  className="button button--primary button--sm"
                  disabled={busy}
                  onClick={() => {
                    const fee = Number(feeInput) || 0
                    const adjustment = adjustInput.trim().startsWith('-')
                      ? -Math.abs(Number(adjustInput.replace('-', '')) || 0)
                      : Number(adjustInput) || 0
                    void run(order.id, () => adminProposeAdjustment(order.id, fee, adjustment, proposeNote))
                    setProposeOpen(false)
                  }}
                >
                  Gửi báo phí
                </button>
                <button
                  type="button"
                  className="button button--ghost button--sm"
                  onClick={() => setProposeOpen(false)}
                >
                  Đóng
                </button>
              </div>
            </div>
          ) : null}

          {order.status === 'new' ? (
            <>
              <button
                type="button"
                className="button button--secondary button--sm"
                style={{ padding: '0.2rem 0.4rem', fontSize: '0.7rem' }}
                disabled={busy}
                onClick={() => void run(order.id, () => adminAddEta(order.id, 30))}
              >
                +30
              </button>
              {order.type !== 'dine_in' ? (
                <button
                  type="button"
                  className="button button--secondary button--sm"
                  disabled={busy || Boolean(order.ready_at)}
                  onClick={() => void run(order.id, () => adminMarkReady(order.id))}
                >
                  {order.ready_at ? 'Đã xong' : 'Xong món'}
                </button>
              ) : null}
              <button
                type="button"
                className="button button--success button--sm"
                disabled={busy}
                onClick={() => void run(order.id, () => adminCompleteOrder(order.id, true))}
              >
                Hoàn tất
              </button>
              {claimed ? (
                <button
                  type="button"
                  className="button button--secondary button--sm"
                  disabled={busy}
                  onClick={() => void run(order.id, () => adminConfirmPayment(order.id))}
                >
                  Xác nhận tiền
                </button>
              ) : null}
              {order.type === 'delivery' ? (
                <button
                  type="button"
                  className="button button--secondary button--sm"
                  disabled={busy}
                  onClick={() => void run(order.id, () => adminMarkMessengerHandoff(order.id))}
                >
                  Chuyển Messenger
                </button>
              ) : null}
              {!hasCancelRequest ? (
                <button
                  type="button"
                  className="button button--danger button--sm"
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
              ) : null}
              {hasCancelRequest ? (
                <>
                  <button
                    type="button"
                    className="button button--primary button--sm"
                    disabled={busy}
                    onClick={() => {
                      if (!window.confirm('Chấp nhận huỷ đơn này?')) return
                      void run(order.id, () => adminResolveCancelRequest(order.id, true))
                    }}
                  >
                    Chấp nhận huỷ
                  </button>
                  <button
                    type="button"
                    className="button button--secondary button--sm"
                    disabled={busy}
                    onClick={() => void run(order.id, () => adminResolveCancelRequest(order.id, false))}
                  >
                    Từ chối huỷ
                  </button>
                </>
              ) : null}
            </>
          ) : null}

          {/* Cờ cần chú ý: bật/tắt ngay trên dashboard. */}
          <button
            type="button"
            className="button button--ghost button--sm admin-order-card__attention"
            aria-label={order.needs_attention ? 'Bỏ đánh dấu đơn cần chú ý' : 'Đánh dấu đơn cần chú ý'}
            disabled={busy}
            onClick={() => {
              if (order.needs_attention) {
                void run(order.id, () => adminSetNeedsAttention(order.id, false, null))
              } else {
                const reason = window.prompt('Lý do cần chú ý (tuỳ chọn):') ?? ''
                void run(order.id, () => adminSetNeedsAttention(order.id, true, reason))
              }
            }}
          style={{ padding: '0.2rem 0.4rem', fontSize: '0.7rem', color: order.needs_attention ? 'var(--color-danger)' : undefined }}
          >
            <TriangleAlert aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>

    {pickerOpen && pickerPlacement ? (
      <div
        className="admin-print-picker"
        role="dialog"
        aria-modal="true"
        aria-label="Thao tác đơn"
      >
        {pickerPlacement.apps.map(({ key, left, top }) => {
          const app = PRINT_APPS.find((item) => item.key === key)
          if (!app) return null
          const active = pickerTarget === key
          return (
            <div
              key={key}
              data-print-app={key}
              className={`admin-print-picker__target admin-print-picker__app${active ? ' is-active' : ''}`}
              style={{ left: `${left}px`, top: `${top}px` }}
              aria-label={`In bằng ${app.label}${key === 'hereprint' ? ' (cần kết nối máy in)' : ''}`}
            >
              <Printer aria-hidden="true" />
              <span>{app.label}</span>
            </div>
          )
        })}
        <div
          data-print-chat
          className={`admin-print-picker__target admin-print-picker__app admin-print-picker__chat${pickerTarget === 'chat' ? ' is-active' : ''}`}
          style={{
            left: `${pickerPlacement.chat.left}px`,
            top: `${pickerPlacement.chat.top}px`,
          }}
          aria-label="Nhắn khách về đơn này"
        >
          <MessageSquareText aria-hidden="true" />
          <span>Nhắn khách</span>
        </div>
        <div
          data-print-cancel
          className={`admin-print-picker__target admin-print-picker__cancel${pickerTarget === 'cancel' ? ' is-active' : ''}`}
          style={{
            left: `${pickerPlacement.cancel.left}px`,
            top: `${pickerPlacement.cancel.top}px`,
          }}
          aria-label="Huỷ thao tác"
        >
          <X aria-hidden="true" />
        </div>
      </div>
    ) : null}
    </>
  )
}
