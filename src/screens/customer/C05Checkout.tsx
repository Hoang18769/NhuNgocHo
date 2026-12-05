import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ClipboardList, CreditCard, MapPin, Smartphone, Store, Wallet } from 'lucide-react'
import { useCart } from '@/features/cart'
import { lineUnitPrice } from '@/features/cartModel'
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
  const {
    lines,
    totalAmount,
    orderType: cartOrderType,
    orderNote: cartOrderNote,
    setOrderType: setCartOrderType,
    setOrderNote: setCartOrderNote,
    checks,
  } = useCart()
  const hasUnavailable = lines.some((line) => checks[line.key]?.available === false)
  const hasUnconfirmedPrice = lines.some((line) => checks[line.key]?.changed === true)
  const [orderType, setOrderType] = useState<OrderType>(cartOrderType)
  const [paymentMethod, setPaymentMethod] = useState<'counter' | 'cash' | 'momo'>(cartOrderType === 'pickup_now' ? 'counter' : 'cash')
  const [fields, setFields] = useState(() => ({ ...INITIAL_FIELDS, orderNote: cartOrderNote }))
  const [attempted, setAttempted] = useState(false)
  const [submitBlocked, setSubmitBlocked] = useState(false)
  const needsContact = orderType !== 'pickup_now'
  const isRequest = orderType !== 'pickup_now' || Boolean(fields.orderNote.trim()) || lines.some((item) => Boolean(item.note.trim()))
  const updateField = (key: keyof CheckoutFields, value: string) => {
    setFields((current) => ({ ...current, [key]: value }))
    if (key === 'orderNote') setCartOrderNote(value)
    setSubmitBlocked(false)
  }
  const updateOrderType = (value: OrderType) => {
    setOrderType(value)
    setCartOrderType(value)
    setPaymentMethod(value === 'pickup_now' ? 'counter' : 'cash')
    setSubmitBlocked(false)
  }
  const submitCheckout = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAttempted(true)
    if (!hasErrors) setSubmitBlocked(true)
  }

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
      {lines.length > 0 && <p className="checkout-inline-note" role="status">Đây là bản xem trước frontend: chưa kiểm tra tồn món hoặc giá mới nhất. Chưa thể gửi đơn trong phiên này.</p>}
      {hasUnavailable && <p className="checkout-validation-error" role="alert">Có món đã được đánh dấu không còn bán. Hãy quay lại giỏ để bỏ món trước khi tiếp tục.</p>}
      {hasUnconfirmedPrice && <p className="checkout-validation-error" role="alert">Giá một hoặc nhiều món đã thay đổi. Hãy xác nhận giá mới trong giỏ hàng trước khi tiếp tục.</p>}

      {lines.length === 0 ? (
        <div className="checkout-empty" role="status">
          <ClipboardList aria-hidden="true" />
          <h2>Giỏ hàng đang trống</h2>
          <p>Thêm món từ thực đơn trước khi tiếp tục.</p>
          <Link className="button button--primary" to="/menu">Xem thực đơn</Link>
        </div>
      ) : (
        <form className="checkout-layout" onSubmit={submitCheckout} noValidate>
          <div className="checkout-form-column">
            <fieldset className="checkout-section">
              <legend><span>01</span> Cách nhận món</legend>
              <div className="checkout-order-types">
                <label className={`checkout-order-type${orderType === 'pickup_now' ? ' is-selected' : ''}`}>
                  <input type="radio" name="orderType" value="pickup_now" checked={orderType === 'pickup_now'} onChange={() => updateOrderType('pickup_now')} />
                  <Store aria-hidden="true" /><span><strong>Lấy tại quán</strong><small>Đặt món ngay</small></span>
                </label>
                <label className={`checkout-order-type${orderType === 'pickup_scheduled' ? ' is-selected' : ''}`}>
                  <input type="radio" name="orderType" value="pickup_scheduled" checked={orderType === 'pickup_scheduled'} onChange={() => updateOrderType('pickup_scheduled')} />
                  <ClipboardList aria-hidden="true" /><span><strong>Hẹn giờ lấy</strong><small>Cần quán duyệt</small></span>
                </label>
                <label className={`checkout-order-type${orderType === 'delivery' ? ' is-selected' : ''}`}>
                  <input type="radio" name="orderType" value="delivery" checked={orderType === 'delivery'} onChange={() => updateOrderType('delivery')} />
                  <MapPin aria-hidden="true" /><span><strong>Giao đi</strong><small>Phí quán báo</small></span>
                </label>
              </div>
              {orderType === 'pickup_now' && <p className="checkout-inline-note">Đơn lấy tại quán không có ghi chú sẽ được gửi theo luồng đặt ngay. Có ghi chú món hoặc ghi chú đơn, quán cần duyệt trước.</p>}
              {orderType !== 'pickup_now' && <p className="checkout-inline-note">Theo quy định, đơn hẹn giờ và đơn giao đi cần quán xác nhận trước khi chuẩn bị.</p>}
            </fieldset>

            <fieldset className="checkout-section">
              <legend><span>02</span> Thanh toán</legend>
              <div className="checkout-payment-options">
                {orderType === 'pickup_now' ? (
                  <>
                    <label className="checkout-payment-option">
                      <input type="radio" name="paymentMethod" value="counter" checked={paymentMethod === 'counter'} onChange={() => { setPaymentMethod('counter'); setSubmitBlocked(false) }} />
                      <Wallet aria-hidden="true" />
                      <span><strong>Tại quầy</strong><small>Thanh toán khi đến lấy món</small></span>
                    </label>
                    <label className="checkout-payment-option">
                      <input type="radio" name="paymentMethod" value="momo" checked={paymentMethod === 'momo'} onChange={() => { setPaymentMethod('momo'); setSubmitBlocked(false) }} />
                      <Smartphone aria-hidden="true" />
                      <span><strong>MoMo</strong><small>Quán xác nhận thanh toán thủ công</small></span>
                    </label>
                  </>
                ) : (
                  <>
                    <label className="checkout-payment-option">
                      <input type="radio" name="paymentMethod" value="cash" checked={paymentMethod === 'cash'} onChange={() => { setPaymentMethod('cash'); setSubmitBlocked(false) }} />
                      <CreditCard aria-hidden="true" />
                      <span><strong>{orderType === 'delivery' ? 'Tiền mặt khi nhận hàng' : 'Tiền mặt khi lấy'}</strong><small>Thanh toán trực tiếp</small></span>
                    </label>
                    <label className="checkout-payment-option">
                      <input type="radio" name="paymentMethod" value="momo" checked={paymentMethod === 'momo'} onChange={() => { setPaymentMethod('momo'); setSubmitBlocked(false) }} />
                      <Smartphone aria-hidden="true" />
                      <span><strong>MoMo</strong><small>QR chỉ hiện sau khi quán chấp nhận</small></span>
                    </label>
                  </>
                )}
              </div>
              {paymentMethod === 'momo' && (
                <p className="checkout-inline-note" role="status">
                  {orderType === 'pickup_now' && !isRequest
                    ? 'Mã QR MoMo chỉ được hiển thị sau khi đơn được tạo. Quán sẽ xác nhận thanh toán thủ công.'
                    : 'Đơn đang chờ quán chấp nhận; hiện chưa có mã QR thanh toán.'}
                </p>
              )}
            </fieldset>

            <fieldset className="checkout-section">
              <legend><span>03</span> Thông tin nhận hàng</legend>
              {orderType === 'pickup_now' && (
                <label className="checkout-field">
                  <span>Tên người nhận <small>(không bắt buộc)</small></span>
                  <input autoComplete="name" value={fields.recipient} onChange={(event) => updateField('recipient', event.target.value)} />
                </label>
              )}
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
              <legend><span>04</span> Ghi chú đơn hàng</legend>
              <label className="checkout-field">
                <span>Ghi chú chung <small>(không bắt buộc)</small></span>
                <textarea rows={3} maxLength={500} value={fields.orderNote} onChange={(event) => updateField('orderNote', event.target.value)} placeholder="Lời nhắn cho quán" />
              </label>
            </fieldset>

            <div className="checkout-submit-block">
              <div className="checkout-routing" role="status">
                <strong>{isRequest ? 'Gửi yêu cầu cho quán · request' : 'Đặt hàng · new'}</strong>
                <span>{isRequest ? 'Đơn cần quán duyệt trước khi chuẩn bị.' : 'Đơn sẽ được đặt trực tiếp sau khi máy chủ xác nhận.'}</span>
              </div>
              {attempted && hasErrors && <p className="checkout-submit-error" role="alert">Vui lòng kiểm tra các trường bắt buộc ở trên.</p>}
              {submitBlocked && !hasErrors && <p className="checkout-submit-error" role="alert">Chưa gửi được đơn: chức năng tạo đơn chưa được kết nối. Thông tin của bạn vẫn ở trên trang.</p>}
              <button type="submit" className="button button--primary button--block" disabled={hasUnavailable || hasUnconfirmedPrice} aria-describedby="checkout-backend-note">
                {isRequest ? 'Gửi yêu cầu cho quán' : 'Đặt hàng'}
              </button>
              <p id="checkout-backend-note" className="checkout-backend-note" role="note">Chế độ frontend: chưa kết nối chức năng tạo đơn, kiểm tra giá/tồn món, khung giờ, khoảng cách giao hoặc thông tin tài khoản. Không có đơn nào được tạo; dữ liệu nhập không bị gửi đi.</p>
            </div>
          </div>

          <aside className="checkout-summary" aria-label="Tóm tắt đơn hàng">
            <div className="checkout-summary__header"><span>Như Ngọc Hồ</span><small>HÓA ĐƠN TẠM TÍNH</small></div>
            <div className="checkout-summary__items">
              {lines.map((item) => (
                <article className="checkout-summary__item" key={item.key}>
                  <div><strong>{item.name}</strong><small>{item.quantity} × {formatVnd(lineUnitPrice(item))}</small>
                    {item.choices.map((choice) => <small key={`${choice.kind ?? 'variant'}-${choice.id}`}>{choice.kind === 'topping' ? `+ ${choice.name} × ${choice.quantity ?? 1}` : choice.name}</small>)}
                    {item.note && <small>Ghi chú món: {item.note}</small>}
                  </div>
                  <strong>{formatVnd(lineUnitPrice(item) * item.quantity)}</strong>
                  {checks[item.key]?.changed === true && <small className="checkout-submit-error">Giá đã thay đổi. Hãy kiểm tra lại giỏ trước khi tiếp tục.</small>}
                  {checks[item.key]?.available === false && <small className="checkout-submit-error">Món hiện không thể đặt</small>}
                </article>
              ))}
            </div>
            <div className="checkout-summary__totals"><div><span>Tạm tính</span><strong>{formatVnd(totalAmount)}</strong></div><div><span>Phí giao hàng</span><span>Quán sẽ báo</span></div></div>
            <div className="checkout-summary__total"><span>Tổng tạm tính</span><strong>{formatVnd(totalAmount)}{orderType === 'delivery' ? ' +' : ''}</strong></div>
            {orderType === 'delivery' && <p className="checkout-summary__note">Phí giao hàng chưa được tính và sẽ do quán đề xuất.</p>}
          </aside>
        </form>
      )}
    </section>
  )
}
