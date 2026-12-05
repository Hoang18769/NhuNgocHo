import { useState } from 'react'
import { ArrowLeft, Check, Clock3, MessageSquareText, PackageCheck, Store, X } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { CustomerPage, CustomerPanel, PrototypeNotice } from './CustomerScreenUI'
import { formatDemoPrice } from './customerFormat'

const progress = [
  { title: 'Đã gửi đến quán', detail: 'Đơn đã được tiếp nhận', done: true },
  { title: 'Quán xác nhận', detail: 'Quán đang chuẩn bị món', done: true },
  { title: 'Đang chuẩn bị', detail: 'Món ngon sắp xong', done: true },
  { title: 'Sẵn sàng nhận', detail: 'Quán sẽ báo khi hoàn tất', done: false },
]

export function C07OrderTracking() {
  const { id, publicId } = useParams()
  const orderCode = id || publicId || '2811-012'
  const [notice, setNotice] = useState('')
  return (
    <CustomerPage title="Theo dõi đơn hàng" description="Mọi cập nhật của quán sẽ xuất hiện trong hành trình đơn hàng của bạn." eyebrow="Đơn hàng">
      <Link to="/orders" className="customer-back-link"><ArrowLeft aria-hidden="true" /> Quay lại đơn hàng</Link>
      <PrototypeNotice>Đơn hàng minh họa · trạng thái và thời gian không phải dữ liệu thực.</PrototypeNotice>
      {notice ? <p className="customer-form-message" role="status">{notice}</p> : null}
      <div className="customer-tracking-grid">
        <div className="customer-tracking-main">
          <section className="customer-order-hero">
            <div className="customer-order-hero__top"><div><span>ĐƠN HÀNG</span><h2>{orderCode}</h2></div><span className="customer-status customer-status--new"><span aria-hidden="true" />Đang chuẩn bị</span></div>
            <div className="customer-order-hero__eta"><Clock3 aria-hidden="true" /><div><span>Thời gian dự kiến</span><strong>Hôm nay, khoảng 12:10</strong></div></div>
            <div className="customer-progress" aria-label="Tiến độ đơn hàng">
              {progress.map((step, index) => <div className={`customer-progress__step${step.done ? ' is-done' : ''}`} key={step.title}>
                <span className="customer-progress__marker">{step.done ? <Check aria-hidden="true" /> : index + 1}</span><div><strong>{step.title}</strong><small>{step.detail}</small></div>
              </div>)}
            </div>
          </section>
          <CustomerPanel title="Món trong đơn" description="Lấy tại quán · Thanh toán tại quầy">
            <div className="customer-receipt-lines"><div><span><strong>Cơm gà sốt cay</strong><small>Phần thường · Ít cay</small></span><span>1 × {formatDemoPrice(89000)}</span></div><div><span><strong>Tokbokki phô mai</strong><small>Thêm chả cá</small></span><span>1 × {formatDemoPrice(63000)}</span></div></div>
            <div className="customer-receipt-total"><span>Tổng tạm tính</span><strong>{formatDemoPrice(152000)}</strong></div>
          </CustomerPanel>
        </div>
        <aside className="customer-tracking-aside">
          <CustomerPanel title="Thông tin nhận món">
            <div className="customer-detail-row"><Store aria-hidden="true" /><div><strong>Như Ngọc Hồ</strong><span>15 Nguyễn Trãi, Quận 5</span></div></div>
            <div className="customer-detail-row"><Clock3 aria-hidden="true" /><div><strong>Đặt lúc 11:42</strong><span>Hôm nay, 28 tháng 11</span></div></div>
          </CustomerPanel>
          <CustomerPanel title="Cần hỗ trợ?">
            <p className="customer-panel-copy">Nhắn trực tiếp với quán nếu bạn có câu hỏi về đơn này.</p>
            <Link to="/chat" className="button button--secondary button--block"><MessageSquareText aria-hidden="true" /> Nhắn tin với quán</Link>
            <button type="button" className="customer-text-button customer-text-button--danger" onClick={() => setNotice('Yêu cầu huỷ chỉ là thao tác xem trước; chưa gửi đến quán.') }><X aria-hidden="true" /> Xin huỷ đơn</button>
          </CustomerPanel>
          <Link to="/orders" className="customer-text-link"><PackageCheck aria-hidden="true" /> Xem tất cả đơn hàng</Link>
        </aside>
      </div>
    </CustomerPage>
  )
}
