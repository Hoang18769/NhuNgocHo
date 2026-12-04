import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, LockKeyhole, Phone, UserRound } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { CustomerPage, PrototypeNotice } from './CustomerScreenUI'

type Mode = 'login' | 'register'

export function C08Login() {
  const location = useLocation()
  const [mode, setMode] = useState<Mode>('login')
  const [showPin, setShowPin] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [message, setMessage] = useState('')
  const [attempted, setAttempted] = useState(false)
  const returnTo = new URLSearchParams(location.search).get('returnTo')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAttempted(true)
    if (!/^0\d{9}$/.test(phone.replace(/[\s.-]/g, ''))) {
      setMessage('Nhập số điện thoại gồm 10 chữ số, bắt đầu bằng 0.')
      return
    }
    if (!/^\d{6}$/.test(pin)) {
      setMessage('Mã PIN cần có đúng 6 chữ số.')
      return
    }
    if (mode === 'register' && !name.trim()) {
      setMessage('Vui lòng nhập tên của bạn.')
      return
    }
    if (mode === 'register' && pin !== confirmPin) {
      setMessage('Hai mã PIN chưa trùng khớp.')
      return
    }
    setMessage('Thông tin đã được kiểm tra trên giao diện. Đăng nhập/đăng ký chưa được gửi vì chưa kết nối dịch vụ tài khoản.')
  }

  return (
    <CustomerPage title="Chào mừng bạn" description="Đăng nhập để theo dõi đơn hàng và lưu lại những món yêu thích.">
      <PrototypeNotice>Dữ liệu chỉ tồn tại trong phiên xem trước này. Chưa có tài khoản nào được tạo hoặc xác thực.</PrototypeNotice>
      <div className="customer-auth-layout">
        <section className="customer-auth-card" aria-labelledby="auth-form-title">
          <div className="customer-auth-card__intro">
            <span className="customer-auth-card__mark" aria-hidden="true"><UserRound /></span>
            <div>
              <h2 id="auth-form-title">{mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</h2>
              <p>{mode === 'login' ? 'Dùng số điện thoại và mã PIN 6 số.' : 'Chỉ mất một phút để bắt đầu.'}</p>
            </div>
          </div>
          <div className="customer-auth-tabs" role="tablist" aria-label="Chọn cách tiếp tục">
            <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'is-active' : ''} onClick={() => { setMode('login'); setMessage(''); setAttempted(false) }}>Đăng nhập</button>
            <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'is-active' : ''} onClick={() => { setMode('register'); setMessage(''); setAttempted(false) }}>Tạo tài khoản</button>
          </div>
          <form className="customer-form" onSubmit={submit} noValidate>
            {mode === 'register' ? (
              <label className="customer-field">
                <span>Họ và tên</span>
                <span className="customer-input-wrap"><UserRound aria-hidden="true" /><input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Tên bạn muốn hiển thị" /></span>
                {attempted && !name.trim() ? <small role="alert">Vui lòng nhập tên của bạn.</small> : null}
              </label>
            ) : null}
            <label className="customer-field">
              <span>Số điện thoại</span>
              <span className="customer-input-wrap"><Phone aria-hidden="true" /><input type="tel" inputMode="numeric" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="09xx xxx xxx" /></span>
            </label>
            <label className="customer-field">
              <span>Mã PIN 6 số</span>
              <span className="customer-input-wrap"><LockKeyhole aria-hidden="true" /><input type={showPin ? 'text' : 'password'} inputMode="numeric" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} maxLength={6} value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••••" /><button className="customer-input-action" type="button" aria-label={showPin ? 'Ẩn mã PIN' : 'Hiện mã PIN'} onClick={() => setShowPin((value) => !value)}>{showPin ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</button></span>
              {attempted && !/^\d{6}$/.test(pin) ? <small role="alert">Mã PIN cần có đúng 6 chữ số.</small> : null}
            </label>
            {mode === 'register' ? (
              <label className="customer-field">
                <span>Nhập lại mã PIN</span>
                <span className="customer-input-wrap"><LockKeyhole aria-hidden="true" /><input type={showPin ? 'text' : 'password'} inputMode="numeric" autoComplete="new-password" maxLength={6} value={confirmPin} onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••••" /></span>
                {attempted && pin !== confirmPin ? <small role="alert">Hai mã PIN chưa trùng khớp.</small> : null}
              </label>
            ) : null}
            {message ? <p className="customer-form-message" role="status">{message}</p> : null}
            <button type="submit" className="button button--primary button--block">{mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</button>
          </form>
          {returnTo ? <p className="customer-auth-return">Sau khi đăng nhập, bạn sẽ quay lại trang vừa chọn.</p> : null}
          <p className="customer-auth-footnote">Tiếp tục đồng nghĩa với việc bạn đồng ý với điều khoản sử dụng của Như Ngọc Hồ.</p>
        </section>
        <aside className="customer-auth-aside">
          <p className="customer-feature-page__eyebrow">Ở đây có gì?</p>
          <h2>Mọi món quen, ngay trong tầm tay.</h2>
          <ul>
            <li>Theo dõi trạng thái đơn hàng</li>
            <li>Lưu món bạn thường gọi</li>
            <li>Quản lý thông tin nhận hàng</li>
          </ul>
          <Link to="/menu" className="customer-text-link">Tiếp tục xem thực đơn</Link>
        </aside>
      </div>
    </CustomerPage>
  )
}
