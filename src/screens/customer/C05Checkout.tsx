import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ClipboardList, MapPin, Store } from 'lucide-react'
import { useCart, cartUnitPrice } from '@/data/cart'
import { fetchMenuData } from '@/data/menu'
import { formatVnd } from '@/lib/money'

type OrderType = 'pickup_now' | 'pickup_scheduled' | 'delivery'

type CheckoutFields = {
  recipient: string
  phone: string
  address: string
  addressNote: string
  orderNote: string
  scheduledFor: string
}

const INITIAL_FIELDS: CheckoutFields = {
  recipient: '',
  phone: '',
  address: '',
  addressNote: '',
  orderNote: '',
  scheduledFor: '',
}

function isValidPhone(value: string) {
  return /^(\+?84|0)(3|5|7|8|9)\d{8}$/.test(value.replace(/[\s.-]/g, ''))
}

export function C05Checkout() {
  const { items, subtotal, updateProduct, confirmPrice } = useCart()
  const cartSnapshot = useRef(items)
  const [checkingCart, setCheckingCart] = useState(() => items.length > 0)
  const [cartChecked, setCartChecked] = useState(() => items.length === 0)
  const [cartError, setCartError] = useState('')
  const [validationAttempt, setValidationAttempt] = useState(0)
  const hasUnavailable = items.some((item) => item.available === false)
  const hasUnconfirmedPrice = items.some((item) => item.previousUnitPrice !== null && !item.priceConfirmed)
  const [orderType, setOrderType] = useState<OrderType>('pickup_now')
  const [fields, setFields] = useState(INITIAL_FIELDS)
  const [attempted, setAttempted] = useState(false)
  const needsContact = orderType !== 'pickup_now'
  const isRequest = orderType !== 'pickup_now' || Boolean(fields.orderNote.trim()) || items.some((item) => Boolean(item.note.trim()))
  const updateField = (key: keyof CheckoutFields, value: string) => setFields((current) => ({ ...current, [key]: value }))

  useEffect(() => {
    let active = true
    const itemsToValidate = cartSnapshot.current
    if (itemsToValidate.length === 0) return () => { active = false }
    fetchMenuData().then((data) => {
      if (!active) return
      const products = new Map(data.products.map((product) => [product.id, product]))
      itemsToValidate.forEach((item) => {
        const latest = products.get(item.product.id)
        updateProduct(item.id, latest ?? { ...item.product, is_active: false, is_available: false })
      })
      setCartChecked(true)
    }).catch(() => {
      if (active) setCartError('Chưa thể kiểm tra menu và giá hiện tại. Giỏ hàng được giữ nguyên.')
    }).finally(() => {
      if (active) setCheckingCart(false)
    })
    return () => { active = false }
  }, [validationAttempt, updateProduct])

  const errors = useMemo(() => ({
    recipient: needsContact && !fields.recipient.trim(),
    phone: needsContact && !isValidPhone(fields.phone),
    address: orderType === 'delivery' && !fields.address.trim(),
    scheduledFor: orderType === 'pickup_scheduled' && !fields.scheduledFor,
  }), [fields, needsContact, orderType])
  const hasErrors = Object.values(errors).some(Boolean)

  return (
    <section className="checkout-page" aria-labelledby="checkout-title">
      <header className="checkout-page__header">
        <Link className="checkout-back" to="/menu"><ArrowLeft aria-hidden="true" /> Tiếp tục chọn món</Link>
        <p className="checkout-page__eyebrow">Như Ngọc Hồ · Xác nhận thông tin</p>
        <h1 id="checkout-title">Thanh toán</h1>
        <p>Kiểm tra đơn hàng và chọn cách nhận món. Phí giao hàng sẽ do quán thông báo.</p>
      </header>
      {checkingCart && items.length > 0 && <p className="checkout-inline-note" role="status">Đang kiểm tra menu và giá hiện tại…</p>}
      {cartError && <div className="checkout-validation-error" role="alert"><p>{cartError}</p><button type="button" className="button button--secondary" onClick={() => { setCheckingCart(true); setCartChecked(false); setCartError(''); setValidationAttempt((value) => value + 1) }}>Thử kiểm tra lại</button></div>}
      {cartChecked && hasUnavailable && <p className="checkout-validation-error" role="alert">Có món không còn bán. Hãy quay lại giỏ để bỏ món trước khi tiếp tục.</p>}
      {cartChecked && hasUnconfirmedPrice && <p className="checkout-validation-error" role="alert">Giá một hoặc nhiều món đã thay đổi. Hãy xác nhận giá mới trong giỏ hàng trước khi tiếp tục.</p>}

      {items.length === 0 ? (
        <div className="checkout-empty" role="status">
          <ClipboardList aria-hidden="true" />
          <h2>Giỏ hàng đang trống</h2>
          <p>Thêm món từ thực đơn trước khi tiếp tục.</p>
          <Link className="button button--primary" to="/menu">Xem thực đơn</Link>
        </div>
      ) : (
        <form className="checkout-layout" onSubmit={(event) => { event.preventDefault(); setAttempted(true) }} noValidate>
          <div className="checkout-form-column">
            <fieldset className="checkout-section">
              <legend><span>01</span> Cách nhận món</legend>
              <div className="checkout-order-types">
                <label className={`checkout-order-type${orderType === 'pickup_now' ? ' is-selected' : ''}`}>
                  <input type="radio" name="orderType" value="pickup_now" checked={orderType === 'pickup_now'} onChange={() => setOrderType('pickup_now')} />
                  <Store aria-hidden="true" /><span><strong>Lấy tại quán</strong><small>Đặt món ngay</small></span>
                </label>
                <label className={`checkout-order-type${orderType === 'pickup_scheduled' ? ' is-selected' : ''}`}>
                  <input type="radio" name="orderType" value="pickup_scheduled" checked={orderType === 'pickup_scheduled'} onChange={() => setOrderType('pickup_scheduled')} />
                  <ClipboardList aria-hidden="true" /><span><strong>Hẹn giờ lấy</strong><small>Cần quán duyệt</small></span>
                </label>
                <label className={`checkout-order-type${orderType === 'delivery' ? ' is-selected' : ''}`}>
                  <input type="radio" name="orderType" value="delivery" checked={orderType === 'delivery'} onChange={() => setOrderType('delivery')} />
                  <MapPin aria-hidden="true" /><span><strong>Giao đi</strong><small>Phí quán báo</small></span>
                </label>
              </div>
              {orderType === 'pickup_now' && <p className="checkout-inline-note">Đơn lấy tại quán không có ghi chú sẽ được gửi theo luồng đặt ngay. Có ghi chú món hoặc ghi chú đơn, quán cần duyệt trước.</p>}
              {orderType !== 'pickup_now' && <p className="checkout-inline-note">Theo quy định, đơn hẹn giờ và đơn giao đi cần quán xác nhận trước khi chuẩn bị.</p>}
            </fieldset>

            <fieldset className="checkout-section">
              <legend><span>02</span> Thông tin nhận hàng</legend>
              {needsContact && (
                <div className="checkout-fields">
                  <label className="checkout-field">
                    <span>Tên người nhận <b aria-hidden="true">*</b></span>
                    <input autoComplete="name" value={fields.recipient} onChange={(event) => updateField('recipient', event.target.value)} aria-invalid={attempted && errors.recipient} />
                    {attempted && errors.recipient && <small role="alert">Vui lòng nhập tên người nhận.</small>}
                  </label>
                  <label className="checkout-field">
                    <span>Số điện thoại <b aria-hidden="true">*</b></span>
                    <input type="tel" inputMode="tel" autoComplete="tel" value={fields.phone} onChange={(event) => updateField('phone', event.target.value)} aria-invalid={attempted && errors.phone} />
                    {attempted && errors.phone && <small role="alert">Nhập số điện thoại Việt Nam hợp lệ.</small>}
                  </label>
                </div>
              )}
              {orderType === 'pickup_now' && <p className="checkout-inline-note">Lấy tại quán không yêu cầu đăng nhập theo đặc tả. Luồng đặt thực tế cần phiên QR hợp lệ.</p>}
              {orderType === 'pickup_scheduled' && (
                <label className="checkout-field checkout-field--spaced">
                  <span>Thời gian muốn lấy <b aria-hidden="true">*</b></span>
                  <input type="datetime-local" value={fields.scheduledFor} onChange={(event) => updateField('scheduledFor', event.target.value)} aria-invalid={attempted && errors.scheduledFor} />
                  {attempted && errors.scheduledFor && <small role="alert">Vui lòng chọn thời gian lấy món.</small>}
                  <small>Khung giờ trống cần được xác nhận từ hệ thống trước khi đặt.</small>
                </label>
              )}
              {orderType === 'delivery' && (
                <>
                  <label className="checkout-field checkout-field--spaced">
                    <span>Địa chỉ giao hàng <b aria-hidden="true">*</b></span>
                    <textarea autoComplete="street-address" rows={2} value={fields.address} onChange={(event) => updateField('address', event.target.value)} aria-invalid={attempted && errors.address} placeholder="Số nhà, đường, phường/xã, quận/huyện" />
                    {attempted && errors.address && <small role="alert">Vui lòng nhập địa chỉ giao hàng.</small>}
                  </label>
                  <label className="checkout-field checkout-field--spaced">
                    <span>Ghi chú tìm địa chỉ</span>
                    <textarea rows={2} value={fields.addressNote} onChange={(event) => updateField('addressNote', event.target.value)} placeholder="Ví dụ: cổng màu xanh, gọi khi đến" />
                  </label>
                  <p className="checkout-limit-note" role="note">Chưa thể kiểm tra khoảng cách giao tối đa trong phiên frontend này. Không thể xác nhận đơn giao đi cho đến khi dịch vụ địa chỉ và giới hạn giao hàng được kết nối.</p>
                </>
              )}
            </fieldset>

            <fieldset className="checkout-section">
              <legend><span>03</span> Ghi chú đơn hàng</legend>
              <label className="checkout-field">
                <span>Ghi chú chung <small>(không bắt buộc)</small></span>
                <textarea rows={3} maxLength={500} value={fields.orderNote} onChange={(event) => updateField('orderNote', event.target.value)} placeholder="Lời nhắn cho quán" />
              </label>
            </fieldset>

            <div className="checkout-submit-block">
              <div className="checkout-routing" role="status">
                <strong>{isRequest ? 'Gửi yêu cầu cho quán' : 'Đặt hàng'}</strong>
                <span>{isRequest ? 'Quán cần xác nhận trước khi chuẩn bị đơn.' : 'Đơn chỉ được tạo sau khi hệ thống xác nhận thành công.'}</span>
              </div>
              {attempted && hasErrors && <p className="checkout-submit-error" role="alert">Vui lòng kiểm tra các trường bắt buộc ở trên.</p>}
              <button type="submit" className="button button--primary button--block" disabled={checkingCart || !cartChecked || hasUnavailable || hasUnconfirmedPrice || Boolean(cartError)} aria-describedby="checkout-backend-note">
                {checkingCart ? 'Đang kiểm tra…' : isRequest ? 'Gửi yêu cầu cho quán' : 'Đặt hàng'}
              </button>
              <p id="checkout-backend-note" className="checkout-backend-note" role="note">Gửi đơn chưa được bật: phiên này không có xác minh được hợp đồng đặt hàng và xác nhận từ backend. Thông tin bạn nhập vẫn được giữ trên trang; chưa có đơn nào được tạo.</p>
            </div>
          </div>

          <aside className="checkout-summary" aria-label="Tóm tắt đơn hàng">
            <div className="checkout-summary__header"><span>Như Ngọc Hồ</span><small>HÓA ĐƠN TẠM TÍNH</small></div>
            <div className="checkout-summary__items">
              {items.map((item) => (
                <article className="checkout-summary__item" key={item.id}>
                  <div><strong>{item.product.name}</strong><small>{item.quantity} × {formatVnd(cartUnitPrice(item))}</small>
                    {item.choices.map((choice) => <small key={choice.id}>{choice.name}</small>)}
                    {item.toppings.map(({ product, quantity }) => <small key={product.id}>+ {product.name} × {quantity}</small>)}
                    {item.note && <small>Ghi chú món: {item.note}</small>}
                  </div>
                  <strong>{formatVnd(cartUnitPrice(item) * item.quantity)}</strong>
                  {item.previousUnitPrice !== null && !item.priceConfirmed && <button type="button" className="button button--secondary" onClick={() => confirmPrice(item.id)}>Đồng ý giá mới · {formatVnd(cartUnitPrice(item))}</button>}
                  {item.available === false && <small className="checkout-submit-error">Món hiện không thể đặt</small>}
                </article>
              ))}
            </div>
            <div className="checkout-summary__totals"><div><span>Tạm tính</span><strong>{formatVnd(subtotal)}</strong></div><div><span>Phí giao hàng</span><span>Quán sẽ báo</span></div></div>
            <div className="checkout-summary__total"><span>Tổng tạm tính</span><strong>{formatVnd(subtotal)}{orderType === 'delivery' ? ' +' : ''}</strong></div>
            {orderType === 'delivery' && <p className="checkout-summary__note">Phí giao hàng chưa được tính và sẽ do quán đề xuất.</p>}
          </aside>
        </form>
      )}
    </section>
  )
}
