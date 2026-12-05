import { useCallback, useEffect, useState } from 'react'
import { friendlyDataError } from '@/lib/errors'
import { Link, useParams } from 'react-router-dom'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import {
  REQUEST_REASON_LABELS,
  STATUS_LABELS,
  TYPE_LABELS,
  adminAddEta,
  adminApproveRequest,
  adminCancelOrder,
  adminCompleteOrder,
  adminMarkMessengerHandoff,
  adminMarkReady,
  adminProposeAdjustment,
  adminRejectRequest,
  fetchOrder,
  fetchOrderEvents,
} from '@/data/orders'
import type { OrderEvent, OrderWithItems } from '@/data/orders'
import { formatDateTime, formatTime } from '@/lib/datetime'
import { formatVnd, parseVndInput } from '@/lib/money'

/** A-03 — Chi tiết đơn (/admin/orders/:id), có khối A-04 duyệt request. */
export function A03OrderDetail() {
  const params = useParams<{ id: string }>()
  const orderId = Number(params.id)

  const [state, setState] = useState<'loading' | 'error' | 'success'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [order, setOrder] = useState<OrderWithItems | null>(null)
  const [events, setEvents] = useState<OrderEvent[]>([])
  const [reloadKey, setReloadKey] = useState(0)
  const [actionError, setActionError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [feeInput, setFeeInput] = useState('0')
  const [adjustInput, setAdjustInput] = useState('0')
  const [note, setNote] = useState('')

  useEffect(() => {
    if (!Number.isInteger(orderId)) return
    let cancelled = false
    Promise.all([fetchOrder(orderId), fetchOrderEvents(orderId)])
      .then(([detail, eventRows]) => {
        if (cancelled) return
        setOrder(detail)
        setEvents(eventRows)
        setFeeInput(String(detail.delivery_fee))
        setAdjustInput(String(detail.adjustment_amount))
        setNote(detail.adjustment_note ?? '')
        setState('success')
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setState('error')
        setError(friendlyDataError(err))
      })
    return () => {
      cancelled = true
    }
  }, [orderId, reloadKey])

  const run = useCallback(async (action: () => Promise<void>, successMessage: string) => {
    setActionError(null)
    setMessage(null)
    setBusy(true)
    try {
      await action()
      setMessage(successMessage)
      setReloadKey((key) => key + 1)
    } catch (err) {
      setActionError(friendlyDataError(err))
    } finally {
      setBusy(false)
    }
  }, [])

  function readMoney(raw: string, label: string): number | null {
    const parsed = parseVndInput(raw)
    if (parsed === null) {
      setActionError(`${label} phải là số tiền hợp lệ.`)
      return null
    }
    return parsed
  }

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader
        actions={
          <Link className="button button--ghost" to="/admin">
            ← Về hàng đợi
          </Link>
        }
      />

      <ScreenState
        state={Number.isInteger(orderId) ? state : 'error'}
        errorMessage={
          Number.isInteger(orderId) ? (error ?? 'Không tải được đơn.') : 'Mã đơn không hợp lệ.'
        }
        onRetry={() => setReloadKey((key) => key + 1)}
      >
        {order ? (
          <>
            <div className="admin-panel">
              <div className="admin-toolbar">
                <span className="admin-badge admin-badge--readonly">
                  {STATUS_LABELS[order.status]}
                </span>
                <span className="admin-field__hint">{TYPE_LABELS[order.type]}</span>
              </div>

              {order.request_reasons.length > 0 ? (
                <p className="admin-field__hint">
                  Lý do vào duyệt:{' '}
                  {order.request_reasons
                    .map((reason) => REQUEST_REASON_LABELS[reason] ?? reason)
                    .join(', ')}
                </p>
              ) : null}

              <div className="admin-form-grid">
                <div>
                  <p className="admin-subheading">Khách</p>
                  <p>{order.contact_name ?? '—'}</p>
                  <p className="admin-field__hint">{order.contact_phone ?? '—'}</p>
                </div>
                <div>
                  <p className="admin-subheading">Thời gian</p>
                  <p className="admin-field__hint">
                    Tạo: {formatDateTime(order.created_at)}
                    <br />
                    Nhận dự kiến: {formatTime(order.scheduled_for ?? order.estimated_ready_at)}
                    {order.scheduled_for ? ' (hẹn giờ)' : ''}
                    <br />
                    Sẵn sàng: {formatTime(order.ready_at)}
                  </p>
                </div>
                <div>
                  <p className="admin-subheading">Thanh toán</p>
                  <p className="admin-field__hint">
                    {order.payment_method === 'momo' ? 'MoMo' : 'Tiền mặt'} ·{' '}
                    {order.payment_status === 'paid' ? 'Đã thu' : 'Chưa thu'}
                  </p>
                </div>
                {order.type === 'delivery' ? (
                  <div>
                    <p className="admin-subheading">Giao hàng</p>
                    <p className="admin-field__hint">
                      {order.delivery_recipient_name ?? '—'} · {order.delivery_recipient_phone ?? '—'}
                      <br />
                      {order.delivery_address ?? '—'}
                      <br />
                      {order.distance_km != null ? `${order.distance_km} km` : 'Chưa có khoảng cách'}
                    </p>
                  </div>
                ) : null}
              </div>

              <p className="admin-subheading">Món</p>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Số lượng</th>
                      <th>Món</th>
                      <th>Đơn giá</th>
                      <th>Thành tiền</th>
                      <th>Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.items.map((item) => (
                      <tr key={item.id}>
                        <td>{item.quantity}</td>
                        <td>{item.product_name}</td>
                        <td>{formatVnd(item.unit_price)}</td>
                        <td>{formatVnd(item.line_total)}</td>
                        <td>{item.note ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="admin-field__hint">
                Tạm tính {formatVnd(order.subtotal)} · Phí ship {formatVnd(order.delivery_fee)} ·
                Điều chỉnh {formatVnd(order.adjustment_amount)}
                <br />
                <strong>Tổng {formatVnd(order.total)}</strong>
              </div>

              {order.cancel_requested_at ? (
                <p className="admin-error">
                  Khách xin huỷ lúc {formatDateTime(order.cancel_requested_at)}
                  {order.cancel_request_late ? ' (MUỘN)' : ''}
                  {order.cancel_request_reason ? ` — ${order.cancel_request_reason}` : ''}
                </p>
              ) : null}

              {order.note ? <p className="admin-field__hint">Ghi chú khách: {order.note}</p> : null}
            </div>

            {message ? <p className="admin-success">{message}</p> : null}
            {actionError ? <p className="admin-error">{actionError}</p> : null}

            {order.status === 'request' ? (
              <div className="admin-panel">
                <p className="admin-panel__title">Duyệt yêu cầu (A-04)</p>

                <div className="admin-form-grid">
                  <div className="admin-field">
                    <label className="admin-field__label" htmlFor="fee">
                      Phí ship (đ)
                    </label>
                    <input
                      id="fee"
                      className="admin-input"
                      inputMode="numeric"
                      value={feeInput}
                      onChange={(event) => setFeeInput(event.target.value)}
                    />
                    <div className="admin-actions">
                      <button
                        type="button"
                        className="button button--secondary"
                        onClick={() => {
                          const current = parseVndInput(feeInput) ?? 0
                          setFeeInput(String(Math.max(0, current - 5000)))
                        }}
                      >
                        −5.000
                      </button>
                      <button
                        type="button"
                        className="button button--secondary"
                        onClick={() => {
                          const current = parseVndInput(feeInput) ?? 0
                          setFeeInput(String(current + 5000))
                        }}
                      >
                        +5.000
                      </button>
                    </div>
                  </div>
                  <div className="admin-field">
                    <label className="admin-field__label" htmlFor="adjust">
                      Điều chỉnh giá (đ, âm = giảm)
                    </label>
                    <input
                      id="adjust"
                      className="admin-input"
                      inputMode="numeric"
                      value={adjustInput}
                      onChange={(event) => setAdjustInput(event.target.value)}
                    />
                  </div>
                  <div className="admin-field admin-form-grid__full">
                    <label className="admin-field__label" htmlFor="note">
                      Ghi chú gửi khách
                    </label>
                    <input
                      id="note"
                      className="admin-input"
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                  </div>
                </div>

                <div className="admin-actions">
                  <button
                    type="button"
                    className="button button--primary"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () => adminApproveRequest(order.id),
                        'Đã chấp nhận, đơn sang Mới.',
                      )
                    }
                  >
                    Chấp nhận (không phí)
                  </button>
                  <button
                    type="button"
                    className="button button--secondary"
                    disabled={busy}
                    onClick={() => {
                      const fee = readMoney(feeInput, 'Phí ship')
                      if (fee === null) return
                      const adjustment = adjustInput.trim().startsWith('-')
                        ? -Math.abs(parseVndInput(adjustInput.replace('-', '')) ?? 0)
                        : parseVndInput(adjustInput) ?? 0
                      void run(
                        () => adminProposeAdjustment(order.id, fee, adjustment, note),
                        'Đã báo phí/giá, chờ khách xác nhận.',
                      )
                    }}
                  >
                    Báo phí / giá
                  </button>
                  <button
                    type="button"
                    className="button button--secondary"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () => adminMarkMessengerHandoff(order.id),
                        'Đã ghi chuyển Messenger.',
                      )
                    }
                  >
                    Chuyển Messenger
                  </button>
                  <button
                    type="button"
                    className="button button--ghost"
                    disabled={busy}
                    onClick={() => {
                      const reason = window.prompt('Lý do từ chối:')
                      if (reason?.trim()) {
                        void run(
                          () => adminRejectRequest(order.id, reason.trim()),
                          'Đã từ chối yêu cầu.',
                        )
                      }
                    }}
                  >
                    Từ chối
                  </button>
                </div>
              </div>
            ) : null}

            {order.status === 'new' ? (
              <div className="admin-panel">
                <p className="admin-panel__title">Xử lý đơn</p>
                <div className="admin-actions">
                  <button
                    type="button"
                    className="button button--secondary"
                    disabled={busy}
                    onClick={() =>
                      void run(() => adminAddEta(order.id, 30), 'Đã cộng 30 phút, đã báo khách.')
                    }
                  >
                    +30 phút
                  </button>
                  <button
                    type="button"
                    className="button button--secondary"
                    disabled={busy}
                    onClick={() => void run(() => adminMarkReady(order.id), 'Đã báo món sẵn sàng.')}
                  >
                    Xong món
                  </button>
                  <button
                    type="button"
                    className="button button--primary"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () => adminCompleteOrder(order.id, true),
                        'Đơn đã hoàn tất và ghi đã thu.',
                      )
                    }
                  >
                    Hoàn tất &amp; đã thu
                  </button>
                  <button
                    type="button"
                    className="button button--ghost"
                    disabled={busy}
                    onClick={() => {
                      const reason = window.prompt('Lý do huỷ đơn:')
                      if (reason?.trim()) {
                        void run(
                          () => adminCancelOrder(order.id, reason.trim()),
                          'Đã huỷ đơn.',
                        )
                      }
                    }}
                  >
                    Huỷ đơn
                  </button>
                </div>
              </div>
            ) : null}

            <div className="admin-panel">
              <p className="admin-panel__title">Lịch sử trạng thái</p>
              {events.length === 0 ? (
                <p className="admin-field__hint">Chưa có sự kiện.</p>
              ) : (
                <div className="admin-list">
                  {events.map((event) => (
                    <div className="admin-row" key={event.id}>
                      <div className="admin-row__main">
                        <span className="admin-row__title">{event.event}</span>
                        <span className="admin-row__meta">
                          {formatDateTime(event.created_at)} · {event.actor}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : null}
      </ScreenState>
    </section>
  )
}
