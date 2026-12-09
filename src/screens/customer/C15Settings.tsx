import { useState, type FormEvent } from 'react'
import { Bell, ChevronRight, CircleHelp, Loader2, LogOut, ShieldCheck, Smartphone } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { CustomerPage, CustomerPanel } from './CustomerScreenUI'
import { changeCustomerPin, getCurrentCustomer, signOutCustomer } from '@/data/customerAuth'
import { friendlyDataError } from '@/lib/errors'
import { notifyError, notifySuccess } from '@/lib/notify'

const PIN_MESSAGES: Record<string, string> = {
  PIN_INVALID: 'Mã PIN cần đúng 6 chữ số.',
  PIN_UNCHANGED: 'Mã PIN mới trùng mã PIN cũ.',
  CURRENT_PIN_REQUIRED: 'Vui lòng nhập mã PIN hiện tại.',
  LOGIN_REQUIRED: 'Phiên đăng nhập đã hết. Bạn đăng nhập lại nhé.',
}

/**
 * C-15 — Cài đặt (FR-18, FR-20).
 *
 * Đăng xuất và đổi PIN chạy thật. Chưa làm: quyền thông báo đẩy và lưu tuỳ chọn
 * thông báo (cần đăng ký push, thuộc phần sau) — ghi rõ cho khách biết thay vì
 * hiện công tắc giả.
 */
export function C15Settings() {
  const navigate = useNavigate()
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [changing, setChanging] = useState(false)
  const [currentPin, setCurrentPin] = useState('')
  const [newPin, setNewPin] = useState('')

  async function signOut() {
    setBusy(true)
    setError(null)
    try {
      await signOutCustomer()
      navigate('/menu', { replace: true })
    } catch (err) {
      setError(friendlyDataError(err))
    } finally {
      setBusy(false)
      setConfirmLogout(false)
    }
  }

  async function submitPin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setMessage('')
    try {
      const me = await getCurrentCustomer()
      if (!me) throw new Error('LOGIN_REQUIRED')
      await changeCustomerPin(currentPin, newPin)
      const msg = 'Đã đổi mã PIN. Lần sau bạn dùng PIN mới để đăng nhập.'
      setMessage(msg)
      notifySuccess(msg)
      setCurrentPin('')
      setNewPin('')
      setChanging(false)
    } catch (err) {
      const raw = err instanceof Error ? err.message : ''
      const msg = PIN_MESSAGES[raw] ?? friendlyDataError(err)
      setError(msg)
      notifyError(msg)
    } finally {
      setBusy(false)
    }
  }

  return (
    <CustomerPage title="Cài đặt" description="Tuỳ chỉnh cách bạn nhận cập nhật và quản lý phiên truy cập.">
      {message ? <p className="customer-form-message" role="status">{message}</p> : null}
      {error ? <p className="customer-form-message" role="alert">{error}</p> : null}

      <div className="customer-settings-stack">
        <CustomerPanel title="Bảo mật" description="Đổi mã PIN dùng để đăng nhập.">
          {changing ? (
            <form className="customer-inline-form" onSubmit={submitPin}>
              <div className="customer-fields-row">
                <label className="customer-field">
                  <span>PIN hiện tại</span>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={currentPin}
                    onChange={(event) => setCurrentPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  />
                </label>
                <label className="customer-field">
                  <span>PIN mới</span>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={newPin}
                    onChange={(event) => setNewPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  />
                </label>
              </div>
              <div className="customer-actions">
                <button
                  type="submit"
                  className="button button--primary"
                  disabled={busy || currentPin.length !== 6 || newPin.length !== 6}
                >
                  {busy ? 'Đang đổi…' : 'Đổi PIN'}
                </button>
                <button type="button" className="button button--secondary" onClick={() => setChanging(false)}>
                  Huỷ
                </button>
              </div>
            </form>
          ) : (
            <button type="button" className="button button--secondary" onClick={() => setChanging(true)}>
              Đổi mã PIN
            </button>
          )}
        </CustomerPanel>

        <CustomerPanel title="Thông báo" description="Cập nhật về đơn hàng khi đang mở trang.">
          <label className="customer-setting-row">
            <span className="customer-setting-row__icon"><Bell aria-hidden="true" /></span>
            <span className="customer-setting-row__copy">
              <strong>Thông báo trong ứng dụng</strong>
              <small>Đơn hàng đổi trạng thái sẽ hiện ngay trong trang Thông báo</small>
            </span>
            <span className="customer-status customer-status--success">Đang bật</span>
          </label>
          <p className="customer-field__hint">
            Thông báo đẩy ra ngoài trình duyệt chưa mở. Bạn sẽ thấy cập nhật khi mở trang.
          </p>
        </CustomerPanel>

        <CustomerPanel title="Trải nghiệm ứng dụng" description="Thêm Như Ngọc Hồ vào màn hình chính để truy cập nhanh.">
          <div className="customer-setting-row customer-setting-row--static">
            <span className="customer-setting-row__icon"><Smartphone aria-hidden="true" /></span>
            <span className="customer-setting-row__copy">
              <strong>Cài trên iPhone hoặc iPad</strong>
              <small>Trong Safari, chọn Chia sẻ → Thêm vào Màn hình chính.</small>
            </span>
            <ChevronRight aria-hidden="true" />
          </div>
        </CustomerPanel>

        <CustomerPanel title="Tài khoản và hỗ trợ">
          <Link className="customer-setting-row" to="/account">
            <span className="customer-setting-row__icon"><ShieldCheck aria-hidden="true" /></span>
            <span className="customer-setting-row__copy">
              <strong>Thông tin tài khoản</strong>
              <small>Thông tin cá nhân và địa chỉ nhận hàng</small>
            </span>
            <ChevronRight aria-hidden="true" />
          </Link>
          <Link className="customer-setting-row" to="/feedback">
            <span className="customer-setting-row__icon"><CircleHelp aria-hidden="true" /></span>
            <span className="customer-setting-row__copy">
              <strong>Trợ giúp và góp ý</strong>
              <small>Gửi phản hồi về trải nghiệm của bạn</small>
            </span>
            <ChevronRight aria-hidden="true" />
          </Link>
        </CustomerPanel>

        <div className="customer-logout-card">
          <div>
            <strong>Đăng xuất</strong>
            <p>Kết thúc phiên đăng nhập trên thiết bị này.</p>
          </div>
          {confirmLogout ? (
            <div className="customer-actions">
              <button type="button" className="button button--danger" disabled={busy} onClick={() => void signOut()}>
                {busy ? <Loader2 aria-hidden="true" className="spin" /> : null} Xác nhận
              </button>
              <button type="button" className="button button--secondary" onClick={() => setConfirmLogout(false)}>
                Giữ đăng nhập
              </button>
            </div>
          ) : (
            <button type="button" className="button button--secondary" onClick={() => setConfirmLogout(true)}>
              <LogOut aria-hidden="true" /> Đăng xuất
            </button>
          )}
        </div>
      </div>
    </CustomerPage>
  )
}
