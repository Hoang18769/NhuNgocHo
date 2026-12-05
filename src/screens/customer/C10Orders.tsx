import { useMemo, useState } from 'react'
import { ArrowRight, Clock3, PackageCheck, ReceiptText } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CustomerPage, CustomerPanel, PrototypeNotice } from './CustomerScreenUI'
import { formatDemoPrice } from './customerFormat'

type OrderStatus = 'request' | 'new' | 'completed' | 'cancelled'
type DemoOrder = { id: string; status: OrderStatus; date: string; items: string; total: number; eta?: string }
const orders: DemoOrder[] = [
  { id: '2811-012', status: 'new', date: 'Hôm nay, 11:42', items: 'Cơm gà sốt cay × 1 · Tokbokki × 1', total: 152000, eta: 'Dự kiến sẵn sàng lúc 12:10' },
  { id: '2711-006', status: 'request', date: 'Hôm qua, 18:20', items: 'Mì tương đen × 2', total: 178000 },
  { id: '2411-019', status: 'completed', date: '24 thg 11, 19:05', items: 'Gà sốt mật ong × 1 · Trà đào × 2', total: 196000 },
  { id: '2211-004', status: 'cancelled', date: '22 thg 11, 12:14', items: 'Cơm trộn × 1', total: 89000 },
]
const labels: Record<OrderStatus, string> = { request: 'Chờ quán duyệt', new: 'Đang chuẩn bị', completed: 'Hoàn tất', cancelled: 'Đã huỷ' }

export function C10Orders() {
  const [filter, setFilter] = useState<'all' | OrderStatus>('all')
  const visibleOrders = useMemo(() => filter === 'all' ? orders : orders.filter((order) => order.status === filter), [filter])
  return (
    <CustomerPage title="Đơn hàng của bạn" description="Xem lại đơn đã đặt và theo dõi những món đang được chuẩn bị.">
      <PrototypeNotice>Đây là dữ liệu mẫu để xem bố cục. Chưa tải đơn hàng từ tài khoản.</PrototypeNotice>
      <div className="customer-order-summary">
        <div><span>Tổng đơn mẫu</span><strong>4</strong></div><div><span>Đã hoàn tất</span><strong>1</strong></div><div><span>Đơn gần nhất</span><strong>Hôm nay</strong></div>
      </div>
      <CustomerPanel title="Lịch sử đặt món" description="Chọn một đơn để xem trạng thái và chi tiết.">
        <div className="customer-filter-tabs" role="group" aria-label="Lọc đơn hàng">
          {([['all', 'Tất cả'], ['request', 'Chờ duyệt'], ['new', 'Đang làm'], ['completed', 'Hoàn tất'], ['cancelled', 'Đã huỷ']] as const).map(([value, label]) => <button type="button" key={value} className={filter === value ? 'is-active' : ''} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
        </div>
        <div className="customer-order-list">
          {visibleOrders.map((order) => <article className="customer-order-card" key={order.id}>
            <div className="customer-order-card__top"><div><span className="customer-order-card__code">Đơn {order.id}</span><span className="customer-order-card__date">{order.date}</span></div><span className={`customer-status customer-status--${order.status}`}><span aria-hidden="true" />{labels[order.status]}</span></div>
            <p className="customer-order-card__items">{order.items}</p>
            {order.eta ? <p className="customer-order-card__eta"><Clock3 aria-hidden="true" />{order.eta}</p> : null}
            <div className="customer-order-card__bottom"><strong>{formatDemoPrice(order.total)}</strong><Link to={`/orders/${order.id}`} className="customer-order-link">Chi tiết đơn <ArrowRight aria-hidden="true" /></Link></div>
          </article>)}
          {visibleOrders.length === 0 ? <div className="customer-empty-state"><ReceiptText aria-hidden="true" /><strong>Chưa có đơn hàng ở trạng thái này</strong><p>Đơn mới của bạn sẽ xuất hiện tại đây.</p></div> : null}
        </div>
      </CustomerPanel>
      <div className="customer-inline-callout"><PackageCheck aria-hidden="true" /><p>Đặt món lần đầu? <Link to="/menu">Khám phá thực đơn</Link> và tìm món hợp khẩu vị nhé.</p></div>
    </CustomerPage>
  )
}
