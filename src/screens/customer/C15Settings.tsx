import { useState } from 'react'
import { Bell, ChevronRight, CircleHelp, LogOut, ShieldCheck, Smartphone } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CustomerPage, CustomerPanel, PrototypeNotice } from './CustomerScreenUI'

export function C15Settings() {
  const [notifications, setNotifications] = useState(true)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [message, setMessage] = useState('')
  function signOutPreview() {
    setConfirmLogout(false)
    setMessage('Chưa đăng xuất: phiên tài khoản chưa được tích hợp trong bản xem trước.')
  }
  return (
    <CustomerPage title="Cài đặt" description="Tuỳ chỉnh cách bạn nhận cập nhật và quản lý phiên truy cập.">
      <PrototypeNotice>Các tuỳ chọn chỉ phản hồi trong phiên hiện tại; chưa được lưu vào tài khoản.</PrototypeNotice>
      {message ? <p className="customer-form-message" role="status">{message}</p> : null}
      <div className="customer-settings-stack">
        <CustomerPanel title="Thông báo" description="Chọn những cập nhật bạn muốn nhận.">
          <label className="customer-setting-row"><span className="customer-setting-row__icon"><Bell aria-hidden="true" /></span><span className="customer-setting-row__copy"><strong>Thông báo về đơn hàng</strong><small>Trạng thái chuẩn bị và cập nhật từ quán</small></span><input className="customer-switch" type="checkbox" role="switch" checked={notifications} onChange={(event) => setNotifications(event.target.checked)} aria-label="Thông báo về đơn hàng" /></label>
        </CustomerPanel>
        <CustomerPanel title="Trải nghiệm ứng dụng" description="Thêm Như Ngọc Hồ vào màn hình chính để truy cập nhanh.">
          <div className="customer-setting-row customer-setting-row--static"><span className="customer-setting-row__icon"><Smartphone aria-hidden="true" /></span><span className="customer-setting-row__copy"><strong>Cài trên iPhone hoặc iPad</strong><small>Trong Safari, chọn Chia sẻ → Thêm vào Màn hình chính.</small></span><ChevronRight aria-hidden="true" /></div>
        </CustomerPanel>
        <CustomerPanel title="Tài khoản và hỗ trợ">
          <Link className="customer-setting-row" to="/account"><span className="customer-setting-row__icon"><ShieldCheck aria-hidden="true" /></span><span className="customer-setting-row__copy"><strong>Thông tin tài khoản</strong><small>Thông tin cá nhân và địa chỉ nhận hàng</small></span><ChevronRight aria-hidden="true" /></Link>
          <Link className="customer-setting-row" to="/feedback"><span className="customer-setting-row__icon"><CircleHelp aria-hidden="true" /></span><span className="customer-setting-row__copy"><strong>Trợ giúp và góp ý</strong><small>Gửi phản hồi về trải nghiệm của bạn</small></span><ChevronRight aria-hidden="true" /></Link>
        </CustomerPanel>
        <div className="customer-logout-card">
          <div><strong>Đăng xuất</strong><p>Kết thúc phiên đăng nhập trên thiết bị này.</p></div>
          {confirmLogout ? <div className="customer-actions"><button type="button" className="button button--danger" onClick={signOutPreview}>Xác nhận</button><button type="button" className="button button--secondary" onClick={() => setConfirmLogout(false)}>Giữ đăng nhập</button></div> : <button type="button" className="button button--secondary" onClick={() => setConfirmLogout(true)}><LogOut aria-hidden="true" /> Đăng xuất</button>}
        </div>
      </div>
    </CustomerPage>
  )
}
