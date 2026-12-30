import { Fragment, useCallback, useEffect, useState } from 'react'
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
  adminConfirmPayment,
  adminMarkMessengerHandoff,
  adminMarkReady,
  adminMarkRefunded,
  adminSetInternalNote,
  adminSetNeedsAttention,
  adminProposeAdjustment,
  adminRejectRequest,
  adminResolveCancelRequest,
  fetchOrder,
  fetchOrderEvents,
} from '@/data/orders'
import type { OrderDetail, OrderEvent } from '@/data/orders'
import { formatDateTime, formatTime } from '@/lib/datetime'
import { formatVnd, parseVndInput } from '@/lib/money'
import { paymentMethodLabel } from '@/lib/payment'
import { notifyError, notifySuccess } from '@/lib/notify'
import { variantSummary } from '@/features/admin/OrderItemLines'
import { printOrderBill } from '@/features/admin/billShare'
import { useBillTemplate } from '@/features/admin/useBillTemplate'

/** Nhãn 4 trạng thái thanh toán theo BR-39. */
const PAYMENT_LABELS: Record<string, string> = {
  unpaid: 'Chưa thu',
  claimed: 'Khách báo đã chuyển',
  paid: 'Đã thu',
  refunded: 'Đã hoàn',
}

/** Một dòng phụ thu/giảm giá trên hoá đơn (D-57). */
function adjustmentLine(label: string, amount: number): string {
  return `${label}: ${amount > 0 ? '+' : '−'}${formatVnd(Math.abs(amount))}`
}

/** A-03 — Chi tiết đơn (/admin/orders/:id), có khối A-04 duyệt request. */
export function A03OrderDetail() {
  const params = useParams<{ id: string }>()
  const orderId = Number(params.id)

  const [state, setState] = useState<'loading' | 'error' | 'success'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [order, setOrder] = useState<OrderDetail | null>(null)
  const [events, setEvents] = useState<OrderEvent[]>([])
  const [reloadKey, setReloadKey] = useState(0)
  const [actionError, setActionError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [feeInput, setFeeInput] = useState('0')
  const [adjustInput, setAdjustInput] = useState('0')
  const [note, setNote] = useState('')
  const [internalNote, setInternalNote] = useState('')
  const [attentionReason, setAttentionReason] = useState('')
  const [copiedBill, setCopiedBill] = useState(false)
  const [copiedTrackingLink, setCopiedTrackingLink] = useState(false)
  const [printingBill, setPrintingBill] = useState(false)
  const { templateRef } = useBillTemplate()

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
        setInternalNote(detail.internal_note ?? '')
        setAttentionReason(detail.attention_reason ?? '')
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
      notifySuccess(successMessage)
      setReloadKey((key) => key + 1)
    } catch (err) {
      const msg = friendlyDataError(err)
      setActionError(msg)
      notifyError(msg)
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

  const adjustmentCopyLines = order
    ? order.adjustments.length > 0
      ? order.adjustments.map((adjustment) =>
          adjustmentLine(adjustment.label, adjustment.amount),
        )
      : [
          `Điều chỉnh: ${formatVnd(order.adjustment_amount)}${
            order.adjustment_note ? ` (${order.adjustment_note})` : ''
          }`,
        ]
    : []
  async function handlePrintBill() {
    if (!order || printingBill) return
    setPrintingBill(true)
    try {
      const result = await printOrderBill(order, templateRef.current)
      if (result.printedAt) {
        setOrder((prev) =>
          prev && prev.id === order.id ? { ...prev, printed_at: result.printedAt } : prev,
        )
      }
    } finally {
      setPrintingBill(false)
    }
  }

  const proposalSummary = order
    ? [
        order.delivery_fee > 0 ? `phí ${formatVnd(order.delivery_fee)}` : '',
        order.adjustment_amount !== 0
          ? `điều chỉnh ${formatVnd(order.adjustment_amount)}`
          : '',
      ]
        .filter(Boolean)
        .join(', ')
    : ''

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader
        actions={
          <>
            {order ? (
              <Link
                className="button button--secondary"
                to={`/admin/chat?order=${order.id}`}
              >
                Nhắn khách
              </Link>
            ) : null}
            <Link className="button button--ghost" to="/admin">
              ← Về hàng đợi
            </Link>
          </>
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
                {order.needs_attention ? (
                  <span className="admin-badge" style={{ background: '#dc2626', color: '#fff' }}>
                    Cần chú ý{order.attention_reason ? `: ${order.attention_reason}` : ''}
                  </span>
                ) : null}
                {order.printed_at ? (
                  <span
                    className="admin-badge admin-badge--editable"
                    title={`Đã in lúc ${formatDateTime(order.printed_at)}`}
                  >
                    Đã in
                  </span>
                ) : null}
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
                    {paymentMethodLabel(order.payment_method)} ·{' '}
                    {PAYMENT_LABELS[order.payment_status] ?? order.payment_status}
                    {order.payment_claimed_at
                      ? ` · khách báo lúc ${formatTime(order.payment_claimed_at)}`
                      : ''}
                    {order.payment_confirmed_at
                      ? ` · xác nhận lúc ${formatTime(order.payment_confirmed_at)}`
                      : ''}
                  </p>
                  {order.payment_status !== 'paid' && order.payment_status !== 'refunded' ? (
                    <button
                      type="button"
                      className="button button--secondary"
                      disabled={busy}
                      onClick={() =>
                        void run(() => adminConfirmPayment(order.id), 'Đã xác nhận nhận tiền.')
                      }
                    >
                      Xác nhận đã nhận tiền
                    </button>
                  ) : null}
                  {order.payment_status === 'paid' ? (
                    <button
                      type="button"
                      className="button button--ghost"
                      disabled={busy}
                      onClick={() => {
                        if (!window.confirm('Đánh dấu đơn này đã hoàn tiền?')) return
                        void run(() => adminMarkRefunded(order.id), 'Đã đánh dấu hoàn tiền.')
                      }}
                    >
                      Đánh dấu đã hoàn tiền
                    </button>
                  ) : null}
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
                      {order.address_locate_note ? (
                        <>
                          <br />
                          Ghi chú tìm địa chỉ: {order.address_locate_note}
                        </>
                      ) : null}
                    </p>
                  </div>
                ) : null}
              </div>

              <p className="admin-subheading">Món</p>
              <div className="admin-table-wrap admin-order-items-table">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Số lượng</th>
                      <th>Món</th>
                      <th>Lựa chọn</th>
                      <th>Đơn giá</th>
                      <th>Thành tiền</th>
                      <th>Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.items.map((item) => (
                      <Fragment key={item.id}>
                        <tr className="admin-order-item">
                          <td className="admin-order-item__qty">{item.quantity}</td>
                          <td className="admin-order-item__name">{item.product_name}</td>
                          <td>{variantSummary(item) || '—'}</td>
                          <td>{formatVnd(item.unit_price)}</td>
                          <td className="admin-order-item__total">{formatVnd(item.line_total)}</td>
                          <td>{item.note ?? '—'}</td>
                        </tr>
                        {item.toppings.map((topping) => (
                          <tr key={topping.id} className="admin-field__hint">
                            <td>{topping.quantity}</td>
                            <td>↳ {topping.product_name}</td>
                            <td>topping</td>
                            <td>{formatVnd(topping.unit_price)}</td>
                            <td>{formatVnd(topping.line_total)}</td>
                            <td>{topping.note ?? '—'}</td>
                          </tr>
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="admin-mobile-records admin-order-item-records">
                {order.items.map((item) => (
                  <article className="admin-mobile-record" key={item.id}>
                    <div className="admin-mobile-record__header">
                      <div className="admin-mobile-record__identity">
                        <h3 className="admin-mobile-record__title">{item.product_name}</h3>
                        <span>{item.quantity} phần · {variantSummary(item) || 'Không có lựa chọn'}</span>
                      </div>
                      <strong>{formatVnd(item.line_total)}</strong>
                    </div>
                    <dl className="admin-mobile-record__details">
                      <div><dt>Đơn giá</dt><dd>{formatVnd(item.unit_price)}</dd></div>
                      <div><dt>Ghi chú</dt><dd>{item.note ?? '—'}</dd></div>
                    </dl>
                    {item.toppings.map((topping) => (
                      <div className="admin-order-topping" key={topping.id}>
                        <span>{topping.quantity} × {topping.product_name}</span>
                        <strong>{formatVnd(topping.line_total)}</strong>
                      </div>
                    ))}
                  </article>
                ))}
              </div>

              <div className="admin-field__hint">
                <div>
                  Tạm tính {formatVnd(order.subtotal)} · Phí ship{' '}
                  {formatVnd(order.delivery_fee)}
                </div>
                {order.adjustments.length > 0 ? (
                  order.adjustments.map((adjustment) => (
                    <div key={adjustment.id}>
                      {adjustmentLine(adjustment.label, adjustment.amount)}
                    </div>
                  ))
                ) : (
                  <div>
                    Điều chỉnh {formatVnd(order.adjustment_amount)}
                    {order.adjustment_note ? ` (${order.adjustment_note})` : ''}
                  </div>
                )}
                <strong>Tổng {formatVnd(order.total)}</strong>
              </div>

              <div className="admin-actions" style={{ marginTop: '0.5rem' }}>
                <button
                  type="button"
                  className="button button--primary"
                  disabled={printingBill}
                  onClick={() => void handlePrintBill()}
                >
                  {printingBill ? 'Đang tạo ảnh…' : 'In bill'}
                </button>
                <button
                  type="button"
                  className="button button--secondary"
                  onClick={() => {
                    const lines = [
                      `Đơn ${order.code}`,
                      `Khách: ${order.contact_name ?? '—'} · ${order.contact_phone ?? '—'}`,
                      `Loại: ${TYPE_LABELS[order.type]}`,
                      ...order.items.map(
                        (item) =>
                          `${item.quantity}x ${item.product_name}${variantSummary(item) ? ` (${variantSummary(item)})` : ''} — ${formatVnd(item.line_total)}`,
                      ),
                      `Tạm tính: ${formatVnd(order.subtotal)}`,
                      `Phí ship: ${formatVnd(order.delivery_fee)}`,
                      ...adjustmentCopyLines,
                      `Tổng: ${formatVnd(order.total)}`,
                    ]
                    void navigator.clipboard.writeText(lines.join('\n')).then(() => {
                      setCopiedBill(true)
                      window.setTimeout(() => setCopiedBill(false), 2000)
                    })
                  }}
                >
                  {copiedBill ? 'Đã chép' : 'Chép nội dung đơn'}
                </button>
                <button
                  type="button"
                  className="button button--secondary"
                  onClick={() => {
                    const trackingUrl = `${window.location.origin}/o/${order.public_id}`
                    void navigator.clipboard.writeText(trackingUrl).then(() => {
                      setCopiedTrackingLink(true)
                      window.setTimeout(() => setCopiedTrackingLink(false), 2000)
                    }).catch(() => notifyError('Không thể chép link theo dõi đơn.'))
                  }}
                >
                  {copiedTrackingLink ? 'Đã chép link' : 'Chép link theo dõi'}
                </button>
              </div>

              {order.cancel_requested_at ? (
                <div className="admin-panel">
                  <p className="admin-error">
                    Khách xin huỷ lúc {formatDateTime(order.cancel_requested_at)}
                    {order.cancel_request_late ? ' (MUỘN)' : ''}
                    {order.cancel_request_reason ? ` — ${order.cancel_request_reason}` : ''}
                  </p>
                  <div className="admin-actions">
                    <button
                      type="button"
                      className="button button--primary"
                      disabled={busy}
                      onClick={() => {
                        if (!window.confirm('Chấp nhận huỷ đơn này?')) return
                        void run(
                          () => adminResolveCancelRequest(order.id, true),
                          'Đã chấp nhận huỷ đơn.',
                        )
                      }}
                    >
                      Chấp nhận huỷ
                    </button>
                    <button
                      type="button"
                      className="button button--secondary"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => adminResolveCancelRequest(order.id, false),
                          'Đã từ chối yêu cầu huỷ.',
                        )
                      }
                    >
                      Từ chối huỷ
                    </button>
                  </div>
                </div>
              ) : null}

              {order.note ? <p className="admin-field__hint">Ghi chú khách: {order.note}</p> : null}

              <div className="admin-panel">
                <p className="admin-panel__title">Ghi chú nội bộ</p>
                <textarea
                  className="admin-input"
                  rows={3}
                  value={internalNote}
                  onChange={(event) => setInternalNote(event.target.value)}
                  placeholder="Ghi chú chỉ quán thấy..."
                />
                <div className="admin-actions" style={{ marginTop: '0.5rem' }}>
                  <button
                    type="button"
                    className="button button--secondary"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () => adminSetInternalNote(order.id, internalNote),
                        'Đã lưu ghi chú nội bộ.',
                      )
                    }
                  >
                    Lưu ghi chú
                  </button>
                </div>
              </div>

              <div className="admin-panel">
                <p className="admin-panel__title">Cờ cần chú ý</p>
                {order.needs_attention ? (
                  <p className="admin-error">
                    Đang bật: {order.attention_reason ?? 'không có lý do'}
                  </p>
                ) : null}
                <div className="admin-field">
                  <label className="admin-field__label" htmlFor="attention-reason">
                    Lý do (tuỳ chọn)
                  </label>
                  <input
                    id="attention-reason"
                    className="admin-input"
                    value={attentionReason}
                    onChange={(event) => setAttentionReason(event.target.value)}
                    placeholder="Ví dụ: khách khó tính, cần theo dõi..."
                  />
                </div>
                <div className="admin-actions" style={{ marginTop: '0.5rem' }}>
                  {order.needs_attention ? (
                    <button
                      type="button"
                      className="button button--ghost"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => adminSetNeedsAttention(order.id, false, null),
                          'Đã tắt cờ cần chú ý.',
                        )
                      }
                    >
                      Tắt cờ
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="button button--primary"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => adminSetNeedsAttention(order.id, true, attentionReason),
                          'Đã bật cờ cần chú ý.',
                        )
                      }
                    >
                      Bật cờ cần chú ý
                    </button>
                  )}
                </div>
              </div>
            </div>

            {message ? <p className="admin-success">{message}</p> : null}
            {actionError ? <p className="admin-error">{actionError}</p> : null}

            {order.status === 'request' ? (
              <div className="admin-panel">
                <p className="admin-panel__title">Duyệt yêu cầu (A-04)</p>

                {order.awaiting_customer ? (
                  <p className="admin-field__hint" role="status">
                    {`Đang chờ khách phản hồi đề xuất${
                      proposalSummary ? ` (${proposalSummary})` : ''
                    }.`}
                  </p>
                ) : order.customer_confirmed_at ? (
                  <p className="admin-success" role="status">
                    {`Khách đã đồng ý ${proposalSummary || 'đề xuất'}, chờ bạn Chấp nhận.`}
                  </p>
                ) : null}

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
                    disabled={
                      busy ||
                      order.awaiting_customer ||
                      ((order.delivery_fee > 0 || order.adjustment_amount !== 0) &&
                        !order.customer_confirmed_at)
                    }
                    onClick={() =>
                      void run(
                        () => adminApproveRequest(order.id),
                        'Đã chấp nhận, đơn sang Mới.',
                      )
                    }
                  >
                    Chấp nhận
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
