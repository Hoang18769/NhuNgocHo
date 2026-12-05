import { useState } from 'react'
import { Bell, CheckCheck, ChevronRight, PackageCheck, Tag, Truck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CustomerPage, CustomerPanel, PrototypeNotice } from './CustomerScreenUI'

type Notice = { id: number; title: string; body: string; time: string; icon: 'order' | 'ready' | 'offer'; unread: boolean; orderId?: string }
const initialNotices: Notice[] = [
  { id: 1, title: 'Quán đã nhận đơn của bạn', body: 'Đơn 2811-012 đang được quán chuẩn bị.', time: 'Vừa xong', icon: 'order', unread: true, orderId: '2811-012' },
  { id: 2, title: 'Đơn đã sẵn sàng', body: 'Đơn 2411-019 đã sẵn sàng để bạn đến lấy.', time: '24 thg 11', icon: 'ready', unread: true, orderId: '2411-019' },
  { id: 3, title: 'Có món mới trong thực đơn', body: 'Ghé xem những món Hàn mới vừa lên kệ nhé.', time: '20 thg 11', icon: 'offer', unread: false },
]
const icons = { order: PackageCheck, ready: Truck, offer: Tag }

export function C13Notifications() {
  const [notices, setNotices] = useState(initialNotices)
  const [pushEnabled, setPushEnabled] = useState(false)
  const unread = notices.filter((notice) => notice.unread).length
  function markAllRead() { setNotices((items) => items.map((item) => ({ ...item, unread: false }))) }
  function markRead(id: number) { setNotices((items) => items.map((item) => item.id === id ? { ...item, unread: false } : item)) }

  return (
    <CustomerPage title="Thông báo" description="Cập nhật về đơn hàng và những điều mới từ Như Ngọc Hồ.">
      <PrototypeNotice>Thông báo và cài đặt bên dưới chỉ là minh họa; chưa nhận dữ liệu thật hoặc gửi push.</PrototypeNotice>
      <CustomerPanel title={unread ? `${unread} thông báo chưa đọc` : 'Bạn đã xem hết thông báo'} action={unread ? <button type="button" className="customer-text-button" onClick={markAllRead}><CheckCheck aria-hidden="true" /> Đánh dấu đã đọc</button> : undefined}>
        <div className="customer-notification-list">{notices.map((notice) => {
          const Icon = icons[notice.icon]
          return <article className={`customer-notification${notice.unread ? ' is-unread' : ''}`} key={notice.id}>
            <span className="customer-notification__icon"><Icon aria-hidden="true" /></span><div className="customer-notification__body"><div className="customer-notification__heading"><strong>{notice.title}</strong>{notice.unread ? <span aria-label="Chưa đọc" /> : null}</div><p>{notice.body}</p><time>{notice.time}</time></div>
            {notice.orderId ? <Link to={`/orders/${notice.orderId}`} onClick={() => markRead(notice.id)} className="customer-notification__link" aria-label={`Xem đơn ${notice.orderId}`}><ChevronRight aria-hidden="true" /></Link> : <button type="button" onClick={() => markRead(notice.id)} className="customer-notification__link" aria-label="Đánh dấu đã đọc"><ChevronRight aria-hidden="true" /></button>}
          </article>
        })}</div>
        {notices.length === 0 ? <div className="customer-empty-state"><Bell aria-hidden="true" /><strong>Chưa có thông báo mới</strong><p>Thông tin đơn hàng sẽ hiển thị tại đây.</p></div> : null}
      </CustomerPanel>
      <CustomerPanel title="Thông báo trên thiết bị" description="Bật quyền trong trình duyệt để nhận cập nhật khi không mở trang.">
        <label className="customer-setting-row"><span className="customer-setting-row__icon"><Bell aria-hidden="true" /></span><span className="customer-setting-row__copy"><strong>Thông báo đẩy</strong><small>{pushEnabled ? 'Đang bật trên thiết bị này' : 'Đang tắt'}</small></span><input className="customer-switch" type="checkbox" role="switch" checked={pushEnabled} onChange={(event) => setPushEnabled(event.target.checked)} aria-label="Bật thông báo đẩy" /></label>
        <div className="customer-ios-tip"><strong>Dùng iPhone hoặc iPad?</strong><p>Mở trang trong Safari, chạm nút Chia sẻ rồi chọn <b>Thêm vào Màn hình chính</b> để cài trang như một ứng dụng.</p></div>
      </CustomerPanel>
    </CustomerPage>
  )
}
