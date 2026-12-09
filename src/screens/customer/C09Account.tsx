import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { BadgeCheck, Loader2, MapPin, Pencil, Plus, ShieldCheck, Trash2, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CustomerPage, CustomerPanel } from './CustomerScreenUI'
import { getCurrentCustomer } from '@/data/customerAuth'
import type { Customer } from '@/data/customerAuth'
import {
  addAddress,
  fetchAddresses,
  initialsOf,
  removeAddress,
  setDefaultAddress,
  updateAddress,
  updateDisplayName,
} from '@/data/customerProfile'
import type { CustomerAddress } from '@/data/customerProfile'
import { friendlyDataError } from '@/lib/errors'
import { notifyError, notifySuccess } from '@/lib/notify'

const STATUS_LABELS = {
  unverified: 'Chờ xác minh',
  verified: 'Đã xác minh',
  disputed: 'Tranh chấp',
} as const

/**
 * C-09 — Tài khoản của bạn (FR-18, FR-19).
 *
 * Đọc hồ sơ từ `customers` và sổ địa chỉ từ `customer_addresses`. Không có dữ
 * liệu mẫu: khách mới có sổ địa chỉ trống và thấy hướng dẫn thêm.
 */
export function C09Account() {
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [addresses, setAddresses] = useState<CustomerAddress[]>([])
  const [state, setState] = useState<'loading' | 'guest' | 'error' | 'ready'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState('')

  const [editingName, setEditingName] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [addingAddress, setAddingAddress] = useState(false)
  /** `null` = đang thêm mới; có id = đang sửa địa chỉ đó. */
  const [editingAddressId, setEditingAddressId] = useState<number | null>(null)
  const [form, setForm] = useState({ label: '', recipient: '', phone: '', address: '' })
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setState('loading')
    setError(null)
    try {
      const me = await getCurrentCustomer()
      if (!me) {
        setState('guest')
        return
      }
      setCustomer(me)
      setDraftName(me.display_name ?? '')
      setAddresses(await fetchAddresses())
      setState('ready')
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
      setState('error')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!customer || !draftName.trim()) return
    setBusy(true)
    setError(null)
    try {
      await updateDisplayName(customer.id, draftName)
      await load()
      setEditingName(false)
      setNotice('Đã cập nhật tên hiển thị.')
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
    } finally {
      setBusy(false)
    }
  }

  function startAdd() {
    setEditingAddressId(null)
    setForm({ label: '', recipient: '', phone: '', address: '' })
    setAddingAddress((open) => !open || editingAddressId !== null)
  }

  function startEdit(address: CustomerAddress) {
    setEditingAddressId(address.id)
    setForm({
      label: address.label ?? '',
      recipient: address.recipient_name ?? '',
      phone: address.recipient_phone ?? '',
      address: address.address ?? '',
    })
    setAddingAddress(true)
  }

  async function submitAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!customer) return
    setBusy(true)
    setError(null)
    try {
      const input = {
        label: form.label.trim() || null,
        recipient_name: form.recipient.trim() || customer.display_name || '',
        recipient_phone: form.phone.trim() || customer.phone || '',
        address: form.address.trim(),
      }
      if (editingAddressId === null) {
        await addAddress(input)
      } else {
        await updateAddress(editingAddressId, input)
      }
      setForm({ label: '', recipient: '', phone: '', address: '' })
      setAddingAddress(false)
      setEditingAddressId(null)
      setAddresses(await fetchAddresses())
      const noticeMsg = editingAddressId === null ? 'Đã thêm địa chỉ mới.' : 'Đã cập nhật địa chỉ.'
      setNotice(noticeMsg)
      notifySuccess(noticeMsg)
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
    } finally {
      setBusy(false)
    }
  }

  async function makeDefault(id: number) {
    setBusy(true)
    setError(null)
    try {
      await setDefaultAddress(id)
      setAddresses(await fetchAddresses())
      setNotice('Đã đặt làm địa chỉ mặc định.')
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
    } finally {
      setBusy(false)
    }
  }

  async function dropAddress(id: number) {
    if (!window.confirm('Xoá địa chỉ này khỏi sổ địa chỉ?')) return
    setBusy(true)
    setError(null)
    try {
      await removeAddress(id)
      setAddresses(await fetchAddresses())
      setNotice('Đã xoá địa chỉ.')
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
    } finally {
      setBusy(false)
    }
  }

  if (state === 'guest') {
    return (
      <CustomerPage title="Tài khoản của bạn" description="Quản lý thông tin liên hệ và những địa chỉ nhận hàng thường dùng.">
        <CustomerPanel title="Cần đăng nhập">
          <div className="customer-empty-state">
            <UserRound aria-hidden="true" />
            <strong>Đăng nhập để xem tài khoản</strong>
            <p>Lưu địa chỉ để lần sau đặt món nhanh hơn.</p>
            <Link to="/login?returnTo=/account" className="button button--primary">Đăng nhập</Link>
          </div>
        </CustomerPanel>
      </CustomerPage>
    )
  }

  return (
    <CustomerPage title="Tài khoản của bạn" description="Quản lý thông tin liên hệ và những địa chỉ nhận hàng thường dùng.">
      {notice ? <p className="customer-form-message" role="status">{notice}</p> : null}
      {error ? <p className="customer-form-message" role="alert">{error}</p> : null}

      {state === 'loading' ? (
        <CustomerPanel title="Đang tải">
          <div className="customer-empty-state">
            <Loader2 aria-hidden="true" className="spin" />
            <strong>Đang tải hồ sơ…</strong>
          </div>
        </CustomerPanel>
      ) : state === 'error' ? (
        <CustomerPanel title="Không tải được">
          <div className="customer-empty-state">
            <strong>Chưa tải được hồ sơ</strong>
            <button type="button" className="button button--secondary" onClick={() => void load()}>Thử lại</button>
          </div>
        </CustomerPanel>
      ) : customer ? (
        <div className="customer-account-grid">
          <CustomerPanel title="Thông tin cá nhân" description="Thông tin dùng khi bạn đặt món.">
            <div className="customer-profile">
              <span className="customer-avatar" aria-hidden="true">{initialsOf(customer.display_name)}</span>
              <div className="customer-profile__copy">
                <strong>{customer.display_name ?? 'Chưa đặt tên'}</strong>
                <span>{customer.phone ?? '—'}</span>
              </div>
              <span
                className={
                  customer.account_status === 'verified'
                    ? 'customer-status customer-status--success'
                    : 'customer-status'
                }
              >
                <BadgeCheck aria-hidden="true" /> {STATUS_LABELS[customer.account_status]}
              </span>
            </div>
            {editingName ? (
              <form className="customer-inline-form" onSubmit={saveName}>
                <label className="customer-field">
                  <span>Tên hiển thị</span>
                  <input
                    autoFocus
                    value={draftName}
                    onChange={(event) => setDraftName(event.target.value)}
                  />
                </label>
                <div className="customer-actions">
                  <button className="button button--primary" type="submit" disabled={busy}>Lưu tên</button>
                  <button
                    className="button button--secondary"
                    type="button"
                    onClick={() => {
                      setEditingName(false)
                      setDraftName(customer.display_name ?? '')
                    }}
                  >
                    Huỷ
                  </button>
                </div>
              </form>
            ) : (
              <button type="button" className="button button--secondary" onClick={() => setEditingName(true)}>
                <Pencil aria-hidden="true" /> Chỉnh sửa tên
              </button>
            )}
          </CustomerPanel>

          <CustomerPanel title="Trạng thái tài khoản" description="Xác minh giúp quán phục vụ bạn tốt hơn.">
            <div className="customer-verification">
              <ShieldCheck aria-hidden="true" />
              <div>
                <strong>{STATUS_LABELS[customer.account_status]}</strong>
                <p>
                  {customer.account_status === 'verified'
                    ? 'Quán đã xác minh số điện thoại của bạn.'
                    : customer.account_status === 'disputed'
                      ? 'Quán đang xem lại thông tin. Bạn vẫn đặt được đơn lấy tại quán.'
                      : 'Quán xác minh sau lần đầu giao hàng thành công.'}
                </p>
              </div>
            </div>
            <Link to="/settings" className="customer-text-link">Cài đặt bảo mật và thông báo</Link>
          </CustomerPanel>

          <CustomerPanel
            title="Địa chỉ của tôi"
            description="Chọn địa chỉ quen thuộc khi đặt giao hàng."
            action={
              <button type="button" className="button button--secondary" onClick={startAdd}>
                <Plus aria-hidden="true" /> Thêm địa chỉ
              </button>
            }
            className="customer-panel--wide"
          >
            {addresses.length === 0 ? (
              <div className="customer-empty-state">
                <MapPin aria-hidden="true" />
                <strong>Chưa có địa chỉ nào</strong>
                <p>Lưu địa chỉ để lần sau đặt món nhanh hơn.</p>
              </div>
            ) : (
              <div className="customer-address-list">
                {addresses.map((address) => (
                  <article className="customer-address" key={address.id}>
                    <span className="customer-address__icon"><MapPin aria-hidden="true" /></span>
                    <div className="customer-address__body">
                      <div className="customer-address__title">
                        <strong>{address.label ?? 'Địa chỉ'}</strong>
                        {address.is_default ? <span className="customer-tag">Mặc định</span> : null}
                      </div>
                      <p>{address.recipient_name} · {address.recipient_phone}</p>
                      <p>{address.address}</p>
                      <div className="customer-actions">
                        {!address.is_default ? (
                          <button
                            type="button"
                            className="customer-text-button"
                            disabled={busy}
                            onClick={() => void makeDefault(address.id)}
                          >
                            Đặt làm mặc định
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="customer-text-button"
                          disabled={busy}
                          onClick={() => startEdit(address)}
                        >
                          <Pencil aria-hidden="true" /> Sửa
                        </button>
                        <button
                          type="button"
                          className="customer-text-button"
                          disabled={busy}
                          onClick={() => void dropAddress(address.id)}
                        >
                          <Trash2 aria-hidden="true" /> Xoá
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {addingAddress ? (
              <form className="customer-inline-form" onSubmit={submitAddress}>
                <p className="customer-inline-form__title">
                  {editingAddressId === null ? 'Thêm địa chỉ mới' : 'Sửa địa chỉ'}
                </p>
                <div className="customer-fields-row">
                  <label className="customer-field">
                    <span>Nhãn địa chỉ</span>
                    <input
                      value={form.label}
                      onChange={(event) => setForm((f) => ({ ...f, label: event.target.value }))}
                      placeholder="Nhà riêng, văn phòng…"
                    />
                  </label>
                  <label className="customer-field">
                    <span>Tên người nhận</span>
                    <input
                      value={form.recipient}
                      onChange={(event) => setForm((f) => ({ ...f, recipient: event.target.value }))}
                      placeholder={customer.display_name ?? 'Tên người nhận'}
                    />
                  </label>
                  <label className="customer-field">
                    <span>Số điện thoại</span>
                    <input
                      value={form.phone}
                      onChange={(event) => setForm((f) => ({ ...f, phone: event.target.value }))}
                      placeholder={customer.phone ?? '09xx xxx xxx'}
                    />
                  </label>
                </div>
                <label className="customer-field">
                  <span>Địa chỉ</span>
                  <textarea
                    rows={2}
                    value={form.address}
                    onChange={(event) => setForm((f) => ({ ...f, address: event.target.value }))}
                    placeholder="Số nhà, đường, phường/xã, quận/huyện"
                    required
                  />
                </label>
                <div className="customer-actions">
                  <button type="submit" className="button button--primary" disabled={busy || !form.address.trim()}>
                    {editingAddressId === null ? 'Thêm vào danh sách' : 'Lưu thay đổi'}
                  </button>
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={() => {
                      setAddingAddress(false)
                      setEditingAddressId(null)
                      setForm({ label: '', recipient: '', phone: '', address: '' })
                    }}
                  >
                    Đóng
                  </button>
                </div>
              </form>
            ) : null}
          </CustomerPanel>
        </div>
      ) : null}

      <div className="customer-account-footer">
        <UserRound aria-hidden="true" />
        <span>Muốn thay đổi số điện thoại hoặc mã PIN?</span>
        <Link to="/settings">Quản lý đăng nhập</Link>
      </div>
    </CustomerPage>
  )
}
