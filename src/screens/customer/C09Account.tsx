import { useState, type FormEvent } from 'react'
import { BadgeCheck, MapPin, Pencil, Plus, ShieldCheck, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CustomerPage, CustomerPanel, PrototypeNotice } from './CustomerScreenUI'

type Address = { id: number; label: string; recipient: string; phone: string; address: string; isDefault: boolean }
const initialAddresses: Address[] = [
  { id: 1, label: 'Nhà riêng', recipient: 'Ngọc Anh', phone: '090 123 4567', address: '18 Nguyễn Trãi, Phường 3, Quận 5, TP. Hồ Chí Minh', isDefault: true },
  { id: 2, label: 'Văn phòng', recipient: 'Ngọc Anh', phone: '090 123 4567', address: 'Tầng 4, 25 Lê Lợi, Quận 1, TP. Hồ Chí Minh', isDefault: false },
]

export function C09Account() {
  const [displayName, setDisplayName] = useState('Ngọc Anh')
  const [editingName, setEditingName] = useState(false)
  const [draftName, setDraftName] = useState('Ngọc Anh')
  const [addresses, setAddresses] = useState(initialAddresses)
  const [addingAddress, setAddingAddress] = useState(false)
  const [addressLabel, setAddressLabel] = useState('')
  const [addressText, setAddressText] = useState('')
  const [notice, setNotice] = useState('')

  function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draftName.trim()) return
    setDisplayName(draftName.trim())
    setEditingName(false)
    setNotice('Tên hiển thị đã cập nhật trong phiên xem trước.')
  }

  function addAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!addressLabel.trim() || !addressText.trim()) return
    setAddresses((items) => [...items, { id: Date.now(), label: addressLabel.trim(), recipient: displayName, phone: '090 123 4567', address: addressText.trim(), isDefault: items.length === 0 }])
    setAddressLabel('')
    setAddressText('')
    setAddingAddress(false)
    setNotice('Địa chỉ được thêm tạm trong phiên này, chưa lưu lên tài khoản.')
  }

  return (
    <CustomerPage title="Tài khoản của bạn" description="Quản lý thông tin liên hệ và những địa chỉ nhận hàng thường dùng.">
      <PrototypeNotice>Tài khoản minh họa. Thay đổi trên trang này chỉ nằm trong bộ nhớ của phiên xem trước.</PrototypeNotice>
      {notice ? <p className="customer-form-message" role="status">{notice}</p> : null}
      <div className="customer-account-grid">
        <CustomerPanel title="Thông tin cá nhân" description="Thông tin dùng khi bạn đặt món.">
          <div className="customer-profile">
            <span className="customer-avatar" aria-hidden="true">NA</span>
            <div className="customer-profile__copy"><strong>{displayName}</strong><span>090 123 4567</span></div>
            <span className="customer-status customer-status--success"><BadgeCheck aria-hidden="true" /> Đã xác minh</span>
          </div>
          {editingName ? (
            <form className="customer-inline-form" onSubmit={saveName}>
              <label className="customer-field"><span>Tên hiển thị</span><input autoFocus value={draftName} onChange={(event) => setDraftName(event.target.value)} /></label>
              <div className="customer-actions"><button className="button button--primary" type="submit">Lưu tên</button><button className="button button--secondary" type="button" onClick={() => { setEditingName(false); setDraftName(displayName) }}>Huỷ</button></div>
            </form>
          ) : <button type="button" className="button button--secondary" onClick={() => setEditingName(true)}><Pencil aria-hidden="true" /> Chỉnh sửa tên</button>}
        </CustomerPanel>
        <CustomerPanel title="Trạng thái tài khoản" description="Xác minh giúp quán phục vụ bạn tốt hơn.">
          <div className="customer-verification"><ShieldCheck aria-hidden="true" /><div><strong>Tài khoản đã xác minh</strong><p>Số điện thoại đã được xác nhận.</p></div></div>
          <Link to="/settings" className="customer-text-link">Cài đặt bảo mật và thông báo</Link>
        </CustomerPanel>
        <CustomerPanel title="Địa chỉ của tôi" description="Chọn địa chỉ quen thuộc khi đặt giao hàng." action={<button type="button" className="button button--secondary" onClick={() => setAddingAddress((value) => !value)}><Plus aria-hidden="true" /> Thêm địa chỉ</button>} className="customer-panel--wide">
          <div className="customer-address-list">
            {addresses.map((address) => <article className="customer-address" key={address.id}>
              <span className="customer-address__icon"><MapPin aria-hidden="true" /></span>
              <div className="customer-address__body"><div className="customer-address__title"><strong>{address.label}</strong>{address.isDefault ? <span className="customer-tag">Mặc định</span> : null}</div><p>{address.recipient} · {address.phone}</p><p>{address.address}</p>{!address.isDefault ? <button type="button" className="customer-text-button" onClick={() => setAddresses((items) => items.map((item) => ({ ...item, isDefault: item.id === address.id })))}>Đặt làm mặc định</button> : null}</div>
            </article>)}
          </div>
          {addingAddress ? <form className="customer-inline-form" onSubmit={addAddress}>
            <div className="customer-fields-row"><label className="customer-field"><span>Nhãn địa chỉ</span><input value={addressLabel} onChange={(event) => setAddressLabel(event.target.value)} placeholder="Nhà riêng, văn phòng…" required /></label><label className="customer-field"><span>Địa chỉ</span><input value={addressText} onChange={(event) => setAddressText(event.target.value)} placeholder="Số nhà, đường, phường/xã…" required /></label></div>
            <div className="customer-actions"><button type="submit" className="button button--primary">Thêm vào danh sách</button><button type="button" className="button button--secondary" onClick={() => setAddingAddress(false)}>Đóng</button></div>
          </form> : null}
        </CustomerPanel>
      </div>
      <div className="customer-account-footer"><UserRound aria-hidden="true" /><span>Muốn thay đổi số điện thoại hoặc mã PIN?</span><Link to="/login">Quản lý đăng nhập</Link></div>
    </CustomerPage>
  )
}
