import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Check, CheckCheck, Clock3, Copy, MessageSquareText, PackageCheck, Store, X } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { CustomerPage, CustomerPanel } from './CustomerScreenUI'
import { ScreenState } from '@/components/ScreenState'
import { friendlyDataError } from '@/lib/errors'
import { notifyError } from '@/lib/notify'
import { formatVnd } from '@/lib/money'
import { formatDateTime } from '@/lib/datetime'
import { playNewOrderSound } from '@/features/admin/useAdminRealtime'
import { claimPaymentByPublicId, fetchOrderByPublicId, requestCancelByPublicId, respondToProposal } from '@/data/customerOrders'
import type { CustomerOrder } from '@/data/customerOrders'
import { fetchPublicSettings, fillPaymentMessage } from '@/data/publicSettings'
import type { PublicSettings } from '@/data/publicSettings'
import { proposalView } from '@/features/customer/proposal'
import { buildMessengerText } from '@/features/customer/messenger'

/** Nhãn trạng thái theo BR-19. */
const STATUS_LABELS: Record<string, string> = {
  request: 'Chờ quán duyệt',
  new: 'Quán đã nhận, đang chuẩn bị',
  completed: 'Đã hoàn tất',
  cancelled: 'Đã huỷ',
}

const TYPE_LABELS: Record<string, string> = {
  pickup_now: 'Lấy tại quán',
  pickup_scheduled: 'Hẹn giờ lấy',
  delivery: 'Giao đi',
}

const PUBLIC_ORDER_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const PAYMENT_LABELS: Record<string, string> = {
  unpaid: 'Chưa thanh toán',
  claimed: 'Đã báo chuyển khoản',
  paid: 'Đã thanh toán',
  refunded: 'Đã hoàn tiền',
}

/** Các mốc thật đã xảy ra, không bịa mốc chưa tới (FR-12). */
function buildProgress(order: CustomerOrder) {
  const steps: { title: string; detail: string; done: boolean }[] = [
    {
      title: 'Đã gửi đến quán',
      detail: formatDateTime(order.createdAt),
      done: true,
    },
    {
      title: 'Quán xác nhận',
      detail:
        order.approvedAt
          ? formatDateTime(order.approvedAt)
          : order.status === 'new' || order.status === 'completed'
            ? 'Đã duyệt'
            : 'Quán chưa duyệt',
      done: Boolean(order.approvedAt) || order.status === 'new' || order.status === 'completed',
    },
    {
      title: 'Sẵn sàng nhận',
      detail: order.readyAt ? formatDateTime(order.readyAt) : 'Quán sẽ báo khi xong',
      done: Boolean(order.readyAt),
    },
    {
      title: 'Hoàn tất',
      detail: order.completedAt ? formatDateTime(order.completedAt) : '—',
      done: order.status === 'completed',
    },
  ]
  if (order.status === 'cancelled') {
    steps.push({
      title: 'Đã huỷ',
      detail: order.cancelReason ?? formatDateTime(order.cancelledAt ?? order.createdAt),
      done: true,
    })
  }
  return steps
}

/**
 * FR-15/BR-21, BR-22, BR-29: khối đề xuất phí hoặc giá của quán (C-06).
 *
 * Ba trạng thái con của `request` phải phân biệt rõ, không gộp thành "Đang chờ":
 *   1. `awaiting_customer` -> quán đề nghị, khách chưa trả lời: hiện số tiền + 2 nút.
 *   2. `customer_confirmed_at` -> khách đã đồng ý, chờ quán duyệt.
 *   3. còn lại -> chờ quán duyệt.
 * Khách từ chối thì đơn huỷ ngay (BR-29).
 */
function ProposalPanel({
  order,
  onResponded,
}: {
  order: CustomerOrder
  onResponded: () => void
}) {
  const [busy, setBusy] = useState<'accept' | 'reject' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const view = proposalView(order)

  if (view === 'none') return null

  async function respond(accept: boolean) {
    setBusy(accept ? 'accept' : 'reject')
    setError(null)
    try {
      await respondToProposal(order.publicId, accept)
      onResponded()
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
    } finally {
      setBusy(null)
    }
  }

  if (view === 'confirmed') {
    return (
      <CustomerPanel title="Bạn đã đồng ý đề xuất">
        <div className="customer-payment-state">
          <Check aria-hidden="true" />
          <div>
            <strong>Đang chờ quán xác nhận</strong>
            <p>Quán sẽ duyệt đơn ngay sau khi nhận được phản hồi của bạn.</p>
          </div>
        </div>
      </CustomerPanel>
    )
  }

  if (view === 'waiting_admin') {
    return (
      <CustomerPanel title="Quán đang xem đơn">
        <p className="customer-field__hint">
          Quán sẽ báo phí giao hoặc điều chỉnh giá (nếu có) để bạn xác nhận trước khi nhận đơn.
        </p>
      </CustomerPanel>
    )
  }

  return (
    <CustomerPanel
      title="Quán đề nghị"
      description="Bạn xác nhận để quán duyệt đơn. Đơn chỉ được nhận sau khi quán duyệt."
    >
      {order.deliveryFee > 0 ? (
        <div className="customer-detail-row">
          <span>Phí giao</span>
          <strong>{formatVnd(order.deliveryFee)}</strong>
        </div>
      ) : null}
      {order.adjustmentAmount !== 0 ? (
        <div className="customer-detail-row">
          <span>Điều chỉnh giá</span>
          <strong>{formatVnd(order.adjustmentAmount)}</strong>
        </div>
      ) : null}
      {order.adjustmentNote ? (
        <p className="customer-field__hint">Ghi chú của quán: {order.adjustmentNote}</p>
      ) : null}
      <div className="customer-detail-row">
        <span>Tổng sau đề xuất</span>
        <strong>{formatVnd(order.total)}</strong>
      </div>

      {error ? (
        <p className="customer-form-message customer-form-message--error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="customer-actions">
        <button
          type="button"
          className="button button--primary"
          onClick={() => void respond(true)}
          disabled={busy !== null}
        >
          {busy === 'accept' ? 'Đang gửi…' : 'Đồng ý'}
        </button>
        <button
          type="button"
          className="button button--secondary"
          onClick={() => void respond(false)}
          disabled={busy !== null}
        >
          {busy === 'reject' ? 'Đang gửi…' : 'Từ chối'}
        </button>
      </div>
      <p className="customer-field__hint">Từ chối thì đơn sẽ bị huỷ.</p>
    </CustomerPanel>
  )
}

/**
 * FR-16/BR-30: quán chuyển đơn sang Messenger thì khách cần nội dung đơn để gửi.
 *
 * Chỉ hiện sau khi quán đã đánh dấu chuyển (`messenger_handoff_at`) — trước đó
 * không có gì để khách làm. Hệ thống không lưu nội dung thoả thuận (BR-30),
 * chỉ cung cấp chuỗi để dán vào Messenger.
 */
function MessengerPanel({ order }: { order: CustomerOrder }) {
  const [copied, setCopied] = useState(false)

  if (!order.messengerHandoffAt) return null

  const text = buildMessengerText({
    code: order.code,
    type: order.type,
    deliveryAddress: order.deliveryAddress,
    note: order.note,
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    adjustmentAmount: order.adjustmentAmount,
    total: order.total,
    items: order.items,
    recipientName: order.recipientName,
  })

  return (
    <CustomerPanel
      title="Quán đã chuyển đơn sang Messenger"
      description="Chép nội dung đơn rồi dán vào cuộc trò chuyện với quán để thoả thuận."
    >
      <pre className="customer-messenger-text">{text}</pre>
      <div className="customer-actions">
        <button
          type="button"
          className="button button--primary"
          onClick={() => {
            void navigator.clipboard.writeText(text).then(() => {
              setCopied(true)
              window.setTimeout(() => setCopied(false), 2000)
            })
          }}
        >
          <Copy aria-hidden="true" /> {copied ? 'Đã chép' : 'Chép nội dung đơn'}
        </button>
      </div>
    </CustomerPanel>
  )
}

/**
 * FR-17/BR-39: khối thanh toán MoMo.
 *
 * Chỉ hiện khi đơn dùng MoMo và **chưa** thu tiền. Khách thấy ảnh QR quán đã tải
 * ở A-08, lời nhắn chuyển khoản điền sẵn mã đơn, rồi tự báo "đã chuyển".
 * Quán vẫn là bên xác nhận tiền về (A-03) — nút này chỉ đổi `unpaid -> claimed`.
 */
function MomoPaymentPanel({
  order,
  settings,
  onClaimed,
}: {
  order: CustomerOrder
  settings: PublicSettings | null
  onClaimed: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const message = fillPaymentMessage(settings?.paymentMessageTemplate ?? null, {
    code: order.code,
    total: order.total,
  })

  if (order.paymentStatus === 'claimed') {
    return (
      <CustomerPanel title="Thanh toán MoMo">
        <div className="customer-payment-state">
          <CheckCheck aria-hidden="true" />
          <div>
            <strong>Bạn đã báo chuyển khoản</strong>
            <p>Quán sẽ kiểm tra và xác nhận. Không cần báo lại.</p>
          </div>
        </div>
      </CustomerPanel>
    )
  }

  if (order.paymentStatus === 'paid') {
    return (
      <CustomerPanel title="Thanh toán MoMo">
        <div className="customer-payment-state">
          <Check aria-hidden="true" />
          <div>
            <strong>Quán đã nhận được tiền</strong>
            <p>Đơn của bạn đã thanh toán đủ.</p>
          </div>
        </div>
      </CustomerPanel>
    )
  }

  if (order.status === 'request') {
    return (
      <CustomerPanel title="Thanh toán MoMo">
        <p className="customer-field__hint">
          Chờ quán duyệt đơn xong bạn sẽ thấy mã QR để chuyển khoản.
        </p>
      </CustomerPanel>
    )
  }

  async function claim() {
    setBusy(true)
    setError(null)
    try {
      await claimPaymentByPublicId(order.publicId)
      onClaimed()
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
    } finally {
      setBusy(false)
    }
  }

  return (
    <CustomerPanel title="Thanh toán MoMo">
      {settings?.paymentQrUrl ? (
        <div className="customer-payment-qr">
          <img src={settings.paymentQrUrl} alt={`Mã QR MoMo để chuyển ${formatVnd(order.total)}`} />
        </div>
      ) : (
        <p className="customer-field__hint">
          Quán chưa tải ảnh QR lên. Bạn nhắn quán để lấy số tài khoản, hoặc bấm báo chuyển khoản
          bên dưới sau khi đã chuyển.
        </p>
      )}

      <div className="customer-detail-row">
        <span>Số tiền</span>
        <strong>{formatVnd(order.total)}</strong>
      </div>
      <div className="customer-detail-row">
        <span>Lời nhắn</span>
        <strong>{message}</strong>
      </div>
      <div className="customer-actions">
        <button
          type="button"
          className="button button--secondary"
          onClick={() => {
            void navigator.clipboard.writeText(message).then(() => {
              setCopied(true)
              window.setTimeout(() => setCopied(false), 2000)
            })
          }}
        >
          <Copy aria-hidden="true" /> {copied ? 'Đã chép' : 'Chép lời nhắn'}
        </button>
        <button type="button" className="button button--primary" disabled={busy} onClick={() => void claim()}>
          {busy ? 'Đang gửi…' : 'Tôi đã chuyển khoản'}
        </button>
      </div>
      <p className="customer-field__hint">
        Sau khi bấm, quán sẽ thấy đơn của bạn được đánh dấu đã chuyển khoản.
      </p>
      {error ? <p className="customer-form-message" role="alert">{error}</p> : null}
    </CustomerPanel>
  )
}

/** Lý do hay gặp, bấm để điền nhanh rồi sửa lại nếu cần; không tự gửi. */
const CANCEL_REASON_HINTS = ['Đổi ý', 'Đặt nhầm món', 'Chờ lâu quá', 'Muốn đổi địa chỉ']

/**
 * FR-14/BR-23: khách xin huỷ đơn kèm lý do. Quán quyết định
 * (`admin_resolve_cancel_request`), nên đơn **không** tự chuyển `cancelled`.
 * Đã gửi rồi thì chỉ hiện trạng thái chờ, không cho gửi lần hai.
 */
function CancelRequestPanel({ order, onSent }: { order: CustomerOrder; onSent: () => void }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (order.cancelRequestedAt) {
    return (
      <div className="customer-cancel-note" role="status">
        <strong>Đã gửi yêu cầu huỷ đơn</strong>
        <p>
          Gửi lúc {formatDateTime(order.cancelRequestedAt)}
          {order.cancelRequestReason ? ` · Lý do: ${order.cancelRequestReason}` : ''}
        </p>
        <p>Quán sẽ phản hồi. Đơn vẫn giữ trạng thái hiện tại cho tới lúc quán quyết định.</p>
        {order.cancelRequestLate ? (
          <p className="customer-cancel-note__late">
            Yêu cầu gửi sát giờ nhận nên quán đã được gắn cờ huỷ muộn.
          </p>
        ) : null}
      </div>
    )
  }

  if (order.status !== 'new' && order.status !== 'request') return null

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = reason.trim()
    if (!trimmed) {
      setError('Bạn cho quán biết lý do huỷ nhé.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await requestCancelByPublicId(order.publicId, trimmed)
      setOpen(false)
      setReason('')
      onSent()
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        className="customer-text-button customer-text-button--danger"
        onClick={() => setOpen((value) => !value)}
      >
        <X aria-hidden="true" /> {open ? 'Đóng' : 'Xin huỷ đơn'}
      </button>
      {open ? (
        <form className="customer-inline-form" onSubmit={submit}>
          <p className="customer-inline-form__title">Xin huỷ đơn {order.code}</p>
          <p className="customer-field__hint">
            Quán sẽ xem lý do và quyết định. Đơn chưa bị huỷ cho tới khi quán đồng ý.
          </p>
          <div className="customer-actions">
            {CANCEL_REASON_HINTS.map((hint) => (
              <button
                key={hint}
                type="button"
                className="customer-chip"
                onClick={() => setReason(hint)}
              >
                {hint}
              </button>
            ))}
          </div>
          <label className="customer-field">
            <span>Lý do huỷ</span>
            <textarea
              rows={2}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Ví dụ: mình đặt nhầm món, muốn đổi sang món khác"
              required
            />
          </label>
          {error ? <p className="customer-form-message" role="alert">{error}</p> : null}
          <div className="customer-actions">
            <button
              type="submit"
              className="button button--primary"
              disabled={busy || !reason.trim()}
            >
              {busy ? 'Đang gửi…' : 'Gửi yêu cầu huỷ'}
            </button>
            <button
              type="button"
              className="button button--secondary"
              onClick={() => {
                setOpen(false)
                setError(null)
              }}
            >
              Thôi, giữ đơn
            </button>
          </div>
        </form>
      ) : null}
    </>
  )
}

export function C07OrderTracking() {
  const { publicId } = useParams<{ publicId: string }>()
  const publicIdIsValid = Boolean(publicId && PUBLIC_ORDER_ID_PATTERN.test(publicId))
  const [state, setState] = useState<'loading' | 'error' | 'empty' | 'success'>('loading')
  const [loadedPublicId, setLoadedPublicId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [order, setOrder] = useState<CustomerOrder | null>(null)
  const [notice, setNotice] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [settings, setSettings] = useState<PublicSettings | null>(null)

  // Cấu hình công khai chỉ để hiển thị QR và lời nhắn; lỗi thì vẫn xem được đơn.
  useEffect(() => {
    let cancelled = false
    fetchPublicSettings()
      .then((value) => {
        if (!cancelled) setSettings(value)
      })
      .catch(() => {
        if (!cancelled) setSettings(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const reload = useCallback(() => setReloadKey((key) => key + 1), [])

  const prevStatus = useRef<string | null>(null)
  const prevEta = useRef<string | null>(null)

  useEffect(() => {
    if (!publicId || !publicIdIsValid) return
    let cancelled = false
    fetchOrderByPublicId(publicId)
      .then((data) => {
        if (cancelled) return
        setLoadedPublicId(publicId)
        if (!data) {
          setOrder(null)
          setState('empty')
          return
        }
        // Âm thanh khi quán duyệt/xong món/cộng thời gian.
        if (
          prevStatus.current !== null &&
          (prevStatus.current !== data.status || prevEta.current !== data.estimatedReadyAt)
        ) {
          playNewOrderSound()
        }
        prevStatus.current = data.status
        prevEta.current = data.estimatedReadyAt
        setError(null)
        setOrder(data)
        setState('success')
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setLoadedPublicId(publicId)
        setState('error')
        { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
      })
    return () => {
      cancelled = true
    }
  }, [publicId, publicIdIsValid, reloadKey])

  // Làm mới định kỳ để khách thấy +30 phút / trạng thái mới mà không cần bấm.
  useEffect(() => {
    if (!publicId || !publicIdIsValid) return
    const id = window.setInterval(() => setReloadKey((k) => k + 1), 10000)
    return () => window.clearInterval(id)
  }, [publicId, publicIdIsValid])

  const visibleState = !publicIdIsValid
    ? 'empty'
    : loadedPublicId === publicId
      ? state
      : 'loading'

  return (
    <CustomerPage>
      <Link to="/orders" className="customer-back-link">
        <ArrowLeft aria-hidden="true" /> Quay lại đơn hàng
      </Link>
      {notice ? (
        <p className="customer-form-message" role="status">
          {notice}
        </p>
      ) : null}

      <ScreenState
        state={visibleState}
        errorMessage={error ?? 'Không tải được đơn.'}
        onRetry={reload}
        emptyTitle="Không tìm thấy đơn"
        emptyDescription="Đường dẫn không đúng hoặc đơn không còn tồn tại."
        emptyAction={
          <Link to="/menu" className="button button--primary">
            Về thực đơn
          </Link>
        }
      >
        {order ? (
          <div className="customer-tracking-grid">
            <div className="customer-tracking-main">
              <section className="customer-order-hero">
                <div className="customer-order-hero__top">
                  <div>
                    <span>ĐƠN HÀNG</span>
                    <h2>{order.code}</h2>
                  </div>
                  <span className="customer-status customer-status--new">
                    <span aria-hidden="true" />
                    {STATUS_LABELS[order.status] ?? order.status}
                  </span>
                </div>
                {order.estimatedReadyAt ? (
                  <div className="customer-order-hero__eta">
                    <Clock3 aria-hidden="true" />
                    <div>
                      <span>Thời gian dự kiến</span>
                      <strong>{formatDateTime(order.estimatedReadyAt)}</strong>
                    </div>
                  </div>
                ) : null}
                <div className="customer-progress" aria-label="Tiến độ đơn hàng">
                  {buildProgress(order).map((step, index) => (
                    <div
                      className={`customer-progress__step${step.done ? ' is-done' : ''}`}
                      key={step.title}
                    >
                      <span className="customer-progress__marker">
                        {step.done ? <Check aria-hidden="true" /> : index + 1}
                      </span>
                      <div>
                        <strong>{step.title}</strong>
                        <small>{step.detail}</small>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <ProposalPanel order={order} onResponded={reload} />

              <MessengerPanel order={order} />

              <CustomerPanel
                title="Món trong đơn"
                description={`${TYPE_LABELS[order.type] ?? order.type} · ${PAYMENT_LABELS[order.paymentStatus] ?? order.paymentStatus}`}
              >
                <div className="customer-receipt-lines">
                  {order.items.map((item) => (
                    <div key={item.id}>
                      <span>
                        <strong>{item.productName}</strong>
                        {item.variants.length > 0 ? (
                          <small>{item.variants.join(' · ')}</small>
                        ) : null}
                        {item.note ? <small>{item.note}</small> : null}
                      </span>
                      <span>
                        {item.quantity} × {formatVnd(item.unitPrice)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="customer-receipt-total">
                  <span>Tổng</span>
                  <strong>{formatVnd(order.total)}</strong>
                </div>
              </CustomerPanel>

              {order.paymentMethod === 'momo' && order.status !== 'cancelled' ? (
                <MomoPaymentPanel order={order} settings={settings} onClaimed={reload} />
              ) : null}
            </div>

            <aside className="customer-tracking-aside">
              <CustomerPanel title="Thông tin nhận món">
                <div className="customer-detail-row">
                  <Store aria-hidden="true" />
                  <div>
                    <strong>Như Ngọc Hồ</strong>
                    <span>
                      {order.type === 'delivery' && order.deliveryAddress
                        ? order.deliveryAddress
                        : 'Lấy tại quán'}
                    </span>
                  </div>
                </div>
                <div className="customer-detail-row">
                  <Clock3 aria-hidden="true" />
                  <div>
                    <strong>Đặt lúc {formatDateTime(order.createdAt)}</strong>
                    {order.note ? <span>{order.note}</span> : null}
                  </div>
                </div>
              </CustomerPanel>
              <CustomerPanel title="Cần hỗ trợ?">
                <p className="customer-panel-copy">
                  Nhắn trực tiếp với quán nếu bạn có câu hỏi về đơn này.
                </p>
                <Link to={`/chat?order=${order.publicId}`} className="button button--secondary button--block">
                  <MessageSquareText aria-hidden="true" /> Nhắn tin với quán
                </Link>
                {order.status !== 'completed' && order.status !== 'cancelled' ? (
                  <CancelRequestPanel
                    order={order}
                    onSent={() => {
                      setNotice('Đã gửi yêu cầu huỷ. Quán sẽ phản hồi trong ít phút.')
                      reload()
                    }}
                  />
                ) : null}
              </CustomerPanel>
              <Link to="/orders" className="customer-text-link">
                <PackageCheck aria-hidden="true" /> Xem tất cả đơn hàng
              </Link>
            </aside>
          </div>
        ) : null}
      </ScreenState>
    </CustomerPage>
  )
}
