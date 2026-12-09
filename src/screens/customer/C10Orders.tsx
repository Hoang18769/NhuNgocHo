import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowRight, Clock3, Loader2, PackageCheck, ReceiptText, RotateCcw } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { CustomerPage, CustomerPanel } from './CustomerScreenUI'
import { getCurrentCustomer } from '@/data/customerAuth'
import { fetchCustomerOrders } from '@/data/customerOrders'
import type { CustomerOrder } from '@/data/customerOrders'
import { fetchReorderLines } from '@/data/reorder'
import { useCart } from '@/features/cart'
import { friendlyDataError } from '@/lib/errors'
import { notifyError } from '@/lib/notify'
import { formatVnd } from '@/lib/money'
import { formatDateTime } from '@/lib/datetime'

type StatusFilter = 'all' | CustomerOrder['status']

const LABELS: Record<CustomerOrder['status'], string> = {
  request: 'Chờ quán duyệt',
  new: 'Đang chuẩn bị',
  completed: 'Hoàn tất',
  cancelled: 'Đã huỷ',
}

/**
 * C-10 — Đơn của bạn (FR-12).
 *
 * Danh sách đọc từ DB theo khách đang đăng nhập. Không có đơn mẫu: khách mới
 * đăng ký sẽ thấy trạng thái rỗng.
 */
export function C10Orders() {
  const navigate = useNavigate()
  const { addLine } = useCart()
  const [orders, setOrders] = useState<CustomerOrder[]>([])
  const [state, setState] = useState<'loading' | 'guest' | 'error' | 'ready'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [reorderingId, setReorderingId] = useState<number | null>(null)
  const [filter, setFilter] = useState<StatusFilter>('all')

  const load = useCallback(async () => {
    setState('loading')
    setError(null)
    try {
      const customer = await getCurrentCustomer()
      if (!customer) {
        setState('guest')
        return
      }
      setOrders(await fetchCustomerOrders())
      setState('ready')
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
      setState('error')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  /**
   * FR-13: dựng lại giỏ từ đơn cũ **theo giá hiện tại** rồi để khách xem lại ở
   * C-05. Không tự gửi đơn và không rời màn ngay, để khách còn thấy cảnh báo khi
   * có món/lựa chọn đã hết.
   */
  async function reorder(order: CustomerOrder) {
    setReorderingId(order.id)
    setNotice('')
    setError(null)
    try {
      const { lines, skipped, warnings } = await fetchReorderLines(order.id)
      if (lines.length === 0) {
        setNotice(
          skipped.length > 0
            ? `Món trong đơn này không còn bán: ${skipped.join(', ')}.`
            : 'Đơn này không còn món nào để đặt lại.',
        )
        return
      }
      lines.forEach(addLine)
      const notes: string[] = []
      if (skipped.length > 0) {
        notes.push(`bỏ ${skipped.length} món không còn bán (${skipped.join(', ')})`)
      }
      if (warnings.length > 0) {
        notes.push(`${warnings.length} lựa chọn đã hết, xem lại trước khi gửi`)
      }
      setNotice(
        `Đã thêm ${lines.length} món vào giỏ theo giá hiện tại${notes.length > 0 ? `; ${notes.join('; ')}` : ''}.`,
      )
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
    } finally {
      setReorderingId(null)
    }
  }

  const visible = useMemo(
    () => (filter === 'all' ? orders : orders.filter((order) => order.status === filter)),
    [orders, filter],
  )

  const completed = orders.filter((order) => order.status === 'completed').length
  const latest = orders[0]

  if (state === 'guest') {
    return (
      <CustomerPage title="Đơn hàng của bạn" description="Xem lại đơn đã đặt và theo dõi những món đang được chuẩn bị.">
        <CustomerPanel title="Cần đăng nhập">
          <div className="customer-empty-state">
            <ReceiptText aria-hidden="true" />
            <strong>Đăng nhập để xem đơn hàng</strong>
            <p>Đơn bạn đặt khi đã đăng nhập sẽ được lưu lại ở đây.</p>
            <Link to="/login?returnTo=/orders" className="button button--primary">Đăng nhập</Link>
          </div>
        </CustomerPanel>
      </CustomerPage>
    )
  }

  return (
    <CustomerPage title="Đơn hàng của bạn" description="Xem lại đơn đã đặt và theo dõi những món đang được chuẩn bị.">
      {error ? <p className="customer-form-message" role="alert">{error}</p> : null}
      {notice ? (
        <p className="customer-form-message" role="status">
          {notice}{' '}
          <Link to="/checkout" className="customer-text-link">Tới thanh toán</Link>
        </p>
      ) : null}

      {state === 'ready' && orders.length > 0 ? (
        <div className="customer-order-summary">
          <div><span>Tổng đơn</span><strong>{orders.length}</strong></div>
          <div><span>Đã hoàn tất</span><strong>{completed}</strong></div>
          <div>
            <span>Đơn gần nhất</span>
            <strong>{latest ? formatDateTime(latest.createdAt) : '—'}</strong>
          </div>
        </div>
      ) : null}

      <CustomerPanel title="Lịch sử đặt món" description="Chọn một đơn để xem trạng thái và chi tiết.">
        {orders.length > 0 ? (
          <div className="customer-filter-tabs" role="group" aria-label="Lọc đơn hàng">
            {([['all', 'Tất cả'], ['request', 'Chờ duyệt'], ['new', 'Đang làm'], ['completed', 'Hoàn tất'], ['cancelled', 'Đã huỷ']] as const).map(([value, label]) => (
              <button
                type="button"
                key={value}
                className={filter === value ? 'is-active' : ''}
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        {state === 'loading' ? (
          <div className="customer-empty-state">
            <Loader2 aria-hidden="true" className="spin" />
            <strong>Đang tải…</strong>
          </div>
        ) : state === 'error' ? (
          <div className="customer-empty-state">
            <strong>Chưa tải được đơn hàng</strong>
            <button type="button" className="button button--secondary" onClick={() => void load()}>Thử lại</button>
          </div>
        ) : orders.length === 0 ? (
          <div className="customer-empty-state">
            <ReceiptText aria-hidden="true" />
            <strong>Bạn chưa có đơn nào</strong>
            <p>Đơn đầu tiên của bạn sẽ xuất hiện tại đây sau khi đặt món.</p>
            <Link to="/menu" className="button button--primary">Xem thực đơn</Link>
          </div>
        ) : visible.length === 0 ? (
          <div className="customer-empty-state">
            <ReceiptText aria-hidden="true" />
            <strong>Không có đơn ở trạng thái này</strong>
            <p>Chọn “Tất cả” để xem toàn bộ đơn.</p>
          </div>
        ) : (
          <div className="customer-order-list">
            {visible.map((order) => (
              <article className="customer-order-card" key={order.id}>
                <div className="customer-order-card__top">
                  <div>
                    <span className="customer-order-card__code">Đơn {order.code}</span>
                    <span className="customer-order-card__date">{formatDateTime(order.createdAt)}</span>
                  </div>
                  <span className={`customer-status customer-status--${order.status}`}>
                    <span aria-hidden="true" />
                    {LABELS[order.status]}
                  </span>
                </div>
                <p className="customer-order-card__items">
                  {order.items.map((item) => `${item.quantity} × ${item.productName}`).join(' · ') || '—'}
                </p>
                {order.estimatedReadyAt && order.status === 'new' ? (
                  <p className="customer-order-card__eta">
                    <Clock3 aria-hidden="true" />
                    Dự kiến sẵn sàng lúc {formatDateTime(order.estimatedReadyAt)}
                  </p>
                ) : null}
                <div className="customer-order-card__bottom">
                  <strong>{formatVnd(order.total)}</strong>
                  <div className="customer-order-card__actions">
                    {order.status === 'completed' || order.status === 'cancelled' ? (
                      <button
                        type="button"
                        className="customer-text-button"
                        disabled={reorderingId === order.id}
                        onClick={() => void reorder(order)}
                      >
                        {reorderingId === order.id ? (
                          <Loader2 aria-hidden="true" className="spin" />
                        ) : (
                          <RotateCcw aria-hidden="true" />
                        )}
                        Đặt lại
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="customer-order-link"
                      onClick={() => navigate(`/o/${order.publicId}`)}
                    >
                      Chi tiết đơn <ArrowRight aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </CustomerPanel>

      <div className="customer-inline-callout">
        <PackageCheck aria-hidden="true" />
        <p>Đặt món lần đầu? <Link to="/menu">Khám phá thực đơn</Link> và tìm món hợp khẩu vị nhé.</p>
      </div>
    </CustomerPage>
  )
}
