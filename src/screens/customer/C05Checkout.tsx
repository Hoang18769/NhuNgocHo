import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ClipboardList, CreditCard, MapPin, Plus, Smartphone, Store, Wallet, X } from 'lucide-react'
import { useCart } from '@/features/cart'
import { lineUnitPrice } from '@/features/cartModel'
import { newIdempotencyKey, placeOrder } from '@/data/checkout'
import { getRpcErrorCode, friendlyDataError, friendlyErrorMessage } from '@/lib/errors'
import { formatVnd } from '@/lib/money'
import { getCurrentCustomer, normalizePhone } from '@/data/customerAuth'
import { getGuestToken } from '@/data/customerActivity'
import type { Customer } from '@/data/customerAuth'
import { addAddress, fetchAddresses } from '@/data/customerProfile'
import type { AddressInput, CustomerAddress } from '@/data/customerProfile'
import { fetchPublicSettings } from '@/data/publicSettings'
import type { PublicSettings } from '@/data/publicSettings'
import { AddressForm, draftToAddressInput, emptyAddressDraft, type AddressDraft } from '@/features/AddressForm'
import { AddressSuggestions } from '@/features/AddressSuggestions'
import { MapPicker } from '@/features/MapPicker'
import { ScheduledTimePicker } from '@/features/ScheduledTimePicker'
import { distanceKm, formatDistanceKm, isValidLatLng } from '@/lib/geo'
import type { AddressSuggestion } from '@/lib/geocoding'
import { notifyError, notifySuccess } from '@/lib/notify'
import { nowMs } from '@/lib/datetime'

type OrderType = 'pickup_now' | 'pickup_scheduled' | 'delivery'

type CheckoutFields = {
  recipient: string
  phone: string
  address: string
  orderNote: string
  scheduledFor: string
  deliveryLat: number | null
  deliveryLng: number | null
}

type TextFieldKey = 'recipient' | 'phone' | 'address' | 'orderNote' | 'scheduledFor'

const INITIAL_FIELDS: CheckoutFields = {
  recipient: '',
  phone: '',
  address: '',
  orderNote: '',
  scheduledFor: '',
  deliveryLat: null,
  deliveryLng: null,
}

type SettingsState = 'loading' | 'ready' | 'error'
type DeliveryNote = { tone: 'muted' | 'ok' | 'error'; text: string }

const DEFAULT_PICKUP_LEAD_MIN = 60
const DEFAULT_PICKUP_MAX_ADVANCE_HOURS = 24
const REQUIRED_FIELD_ORDER = ['recipient', 'phone', 'scheduledFor', 'address'] as const

function isValidPhone(value: string) {
  return normalizePhone(value) !== null
}

function formatDatetimeLocal(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Giờ hẹn mặc định: giờ hiện tại + `leadMin` phút, làm tròn lên phút kế tiếp. */
function defaultScheduledFor(leadMin: number): string {
  const now = Date.now()
  const minTarget = now + Math.max(leadMin, 1) * 60_000
  const target = new Date(minTarget)
  target.setSeconds(0, 0)
  if (target.getTime() < minTarget) target.setMinutes(target.getMinutes() + 1)
  return formatDatetimeLocal(target)
}

type ScheduledIssue = 'missing' | 'lead' | 'max' | null

function checkScheduledFor(
  raw: string,
  leadMin: number,
  maxAdvanceHours: number,
  nowMs: number,
): ScheduledIssue {
  const value = raw.trim()
  if (!value) return 'missing'
  const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? `${value}:00` : value
  const time = new Date(normalized).getTime()
  if (Number.isNaN(time)) return 'missing'
  if (time <= nowMs || time < nowMs + leadMin * 60_000) return 'lead'
  if (time > nowMs + maxAdvanceHours * 3_600_000) return 'max'
  return null
}

function scheduledIssueMessage(
  issue: Exclude<ScheduledIssue, null>,
  leadMin: number,
  maxAdvanceHours: number,
): string {
  if (issue === 'lead') return `Thời gian lấy món cần sau hiện tại ít nhất ${leadMin} phút.`
  if (issue === 'max') return `Chỉ nhận hẹn giờ lấy trong vòng ${maxAdvanceHours} giờ tới.`
  return 'Vui lòng chọn thời gian lấy món.'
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
    clear,
  } = useCart()
  const hasUnavailable = lines.some((line) => checks[line.key]?.available === false)
  const hasUnconfirmedPrice = lines.some((line) => checks[line.key]?.changed === true)
  const [orderType, setOrderType] = useState<OrderType>(cartOrderType)
  const [paymentMethod, setPaymentMethod] = useState<'counter' | 'cash' | 'momo'>(cartOrderType === 'pickup_now' ? 'counter' : 'cash')
  const [fields, setFields] = useState<CheckoutFields>(() => ({
    ...INITIAL_FIELDS,
    orderNote: cartOrderNote,
    // Mở C-05 khi giỏ đã chọn sẵn "Hẹn giờ lấy" (vd từ C-01 rồi đăng nhập) vẫn có
    // giờ mặc định hợp lệ, không để trống rồi báo thiếu giờ.
    scheduledFor:
      cartOrderType === 'pickup_scheduled'
        ? defaultScheduledFor(DEFAULT_PICKUP_LEAD_MIN)
        : '',
  }))
  const [attempted, setAttempted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  // Mốc thời gian dùng để kiểm tra giờ hẹn; cập nhật khi khách sửa giờ hoặc bấm gửi
  // thay vì gọi Date.now() trong lúc render.
  const [nowMsState, setNowMs] = useState(() => nowMs())
  const navigate = useNavigate()

  const [customer, setCustomer] = useState<Customer | null>(null)
  const [addresses, setAddresses] = useState<CustomerAddress[]>([])
  const [addressesLoading, setAddressesLoading] = useState(false)
  const [addressBookError, setAddressBookError] = useState<string | null>(null)
  const [selectedAddressId, setSelectedAddressId] = useState<number | 'custom' | null>(null)
  const [settings, setSettings] = useState<PublicSettings | null>(null)
  const [settingsState, setSettingsState] = useState<SettingsState>('loading')
  const [showAddressForm, setShowAddressForm] = useState(false)
  const [addressDraft, setAddressDraft] = useState<AddressDraft>(() => emptyAddressDraft())
  const [addressBusy, setAddressBusy] = useState(false)
  const [addressFormError, setAddressFormError] = useState<string | null>(null)
  const [addressSuggestTick, setAddressSuggestTick] = useState(0)
  const formTouchedRef = useRef(false)
  const scheduledTouchedRef = useRef(false)
  const formRef = useRef<HTMLFormElement | null>(null)

  const applySavedAddress = useCallback((address: CustomerAddress) => {
    setSelectedAddressId(address.id)
    setFields((current) => ({
      ...current,
      recipient: address.recipient_name,
      phone: address.recipient_phone,
      address: address.address,
      deliveryLat: address.lat,
      deliveryLng: address.lng,
    }))
  }, [])

  // FR-11/BR-50: điền sẵn thông tin nhận hàng mặc định cho khách đã đăng nhập;
  // FR-07: tải sổ địa chỉ và cấu hình giao hàng (toạ độ quán, khoảng cách tối đa).
  useEffect(() => {
    let cancelled = false
    async function loadDefault() {
      const settingsPromise = fetchPublicSettings()
        .then((value) => ({ ok: true as const, value }))
        .catch(() => ({ ok: false as const }))

      let me: Customer | null = null
      try {
        me = await getCurrentCustomer()
      } catch {
        me = null
      }
      if (cancelled) return
      setCustomer(me)

      if (me) {
        setAddressesLoading(true)
        try {
          const rows = await fetchAddresses()
          if (cancelled) return
          setAddresses(rows)
          setAddressBookError(null)
          const def = rows.find((address) => address.is_default) ?? rows[0]
          if (def && !formTouchedRef.current) {
            applySavedAddress(def)
          } else if (def) {
            setSelectedAddressId('custom')
          }
        } catch {
          if (cancelled) return
          setAddressBookError('Không tải được sổ địa chỉ. Bạn vẫn có thể nhập địa chỉ cho đơn này.')
        } finally {
          if (!cancelled) setAddressesLoading(false)
        }
      }

      const result = await settingsPromise
      if (cancelled) return
      if (result.ok) {
        setSettings(result.value)
        setSettingsState('ready')
      } else {
        setSettings(null)
        setSettingsState('error')
      }
    }
    void loadDefault()
    return () => { cancelled = true }
  }, [applySavedAddress])

  const retrySettings = useCallback(async () => {
    setSettingsState('loading')
    try {
      const value = await fetchPublicSettings()
      setSettings(value)
      setSettingsState('ready')
    } catch {
      setSettings(null)
      setSettingsState('error')
    }
  }, [])

  // Giữ cùng khoá qua các lần bấm để server chặn tạo trùng (FR-10).
  const idempotencyRef = useRef<string | null>(null)
  const needsContact = orderType !== 'pickup_now'
  const isRequest = orderType !== 'pickup_now' || Boolean(fields.orderNote.trim()) || lines.some((item) => Boolean(item.note.trim()))
  const updateField = (key: TextFieldKey, value: string) => {
    if (key === 'recipient' || key === 'phone' || key === 'address') formTouchedRef.current = true
    if (key === 'scheduledFor') {
      scheduledTouchedRef.current = true
      setNowMs(nowMs())
    }
    setFields((current) => ({ ...current, [key]: value }))
    if (key === 'orderNote') setCartOrderNote(value)
  }
  const updateDeliveryPin = (next: { lat: number | null; lng: number | null }) => {
    formTouchedRef.current = true
    setFields((current) => ({ ...current, deliveryLat: next.lat, deliveryLng: next.lng }))
  }
  const updateAddressText = (value: string) => {
    formTouchedRef.current = true
    setFields((current) => ({ ...current, address: value }))
    setAddressSuggestTick((tick) => tick + 1)
  }
  const applySuggestedAddress = (suggestion: AddressSuggestion) => {
    formTouchedRef.current = true
    setFields((current) => ({
      ...current,
      address: suggestion.label,
      deliveryLat: suggestion.lat,
      deliveryLng: suggestion.lng,
    }))
  }
  const updateOrderType = (value: OrderType) => {
    setNowMs(nowMs())
    setOrderType(value)
    setCartOrderType(value)
    setPaymentMethod(value === 'pickup_now' ? 'counter' : 'cash')
    if (value === 'pickup_scheduled' && !scheduledTouchedRef.current) {
      const next = defaultScheduledFor(settings?.pickupMinLeadMin ?? DEFAULT_PICKUP_LEAD_MIN)
      setFields((current) => ({ ...current, scheduledFor: next }))
    }
  }

  // Khi cấu hình quán tải xong (hoặc đổi), cập nhật giờ hẹn mặc định nếu khách chưa tự sửa.
  useEffect(() => {
    if (orderType !== 'pickup_scheduled' || scheduledTouchedRef.current) return
    const next = defaultScheduledFor(settings?.pickupMinLeadMin ?? DEFAULT_PICKUP_LEAD_MIN)
    setFields((current) =>
      current.scheduledFor === next ? current : { ...current, scheduledFor: next },
    )
  }, [orderType, settings])

  // Cập nhật mốc hiện tại mỗi phút để giờ đã qua không còn chọn được / không còn hợp lệ.
  useEffect(() => {
    if (orderType !== 'pickup_scheduled') return
    const timer = window.setInterval(() => setNowMs(nowMs()), 60_000)
    return () => window.clearInterval(timer)
  }, [orderType])

  // Đóng popup lỗi bằng Escape như các modal khác.
  useEffect(() => {
    if (!submitError) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSubmitError(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [submitError])

  const selectedAddress =
    typeof selectedAddressId === 'number'
      ? addresses.find((address) => address.id === selectedAddressId) ?? null
      : null
  const shopReady = settings !== null && isValidLatLng(settings.shopLat, settings.shopLng)
  const pinReady = isValidLatLng(fields.deliveryLat, fields.deliveryLng)
  const deliveryDistance =
    settings !== null && shopReady && pinReady
      ? distanceKm(
          settings.shopLat as number,
          settings.shopLng as number,
          fields.deliveryLat as number,
          fields.deliveryLng as number,
        )
      : null
  const sameAddressText =
    selectedAddress !== null && fields.address.trim() === selectedAddress.address.trim()
  const matchesSelected =
    selectedAddress !== null &&
    sameAddressText &&
    fields.recipient.trim() === selectedAddress.recipient_name.trim() &&
    fields.phone.trim() === selectedAddress.recipient_phone.trim() &&
    fields.deliveryLat === (selectedAddress.lat ?? null) &&
    fields.deliveryLng === (selectedAddress.lng ?? null)

  let deliveryNote: DeliveryNote | null = null
  if (orderType === 'delivery') {
    if (settingsState === 'loading') {
      deliveryNote = { tone: 'muted', text: 'Đang tải cấu hình giao hàng để kiểm tra khoảng cách…' }
    } else if (settingsState === 'error' || settings === null) {
      deliveryNote = {
        tone: 'error',
        text: 'Chưa tải được cấu hình giao hàng nên chưa kiểm tra được khoảng cách giao hàng.',
      }
    } else if (!shopReady) {
      deliveryNote = {
        tone: 'error',
        text: 'Quán chưa cấu hình vị trí trên bản đồ nên chưa thể nhận đơn giao.',
      }
    } else if (!pinReady) {
      deliveryNote = {
        tone: 'error',
        text: 'Vui lòng ghim vị trí giao hàng trên bản đồ để kiểm tra khoảng cách.',
      }
    } else if (deliveryDistance !== null && deliveryDistance > settings.deliveryMaxKm) {
      deliveryNote = {
        tone: 'error',
        text: `Địa chỉ cách quán ${formatDistanceKm(deliveryDistance)}, vượt quá phạm vi giao hàng tối đa ${formatDistanceKm(settings.deliveryMaxKm)}. Vui lòng chọn hoặc thêm địa chỉ gần hơn.`,
      }
    } else if (deliveryDistance !== null) {
      deliveryNote = {
        tone: 'ok',
        text: `Cách quán ${formatDistanceKm(deliveryDistance)} — trong phạm vi giao hàng tối đa ${formatDistanceKm(settings.deliveryMaxKm)}.`,
      }
    }
  }
  const deliveryBlocked = orderType === 'delivery' && (deliveryNote === null || deliveryNote.tone !== 'ok')

  async function submitNewAddress() {
    setAddressBusy(true)
    setAddressFormError(null)
    try {
      const input: AddressInput = draftToAddressInput(
        addressDraft,
        customer?.display_name ?? '',
        customer?.phone ?? '',
      )
      const saved = await addAddress(input)
      setAddresses((current) => [...current, saved])
      applySavedAddress(saved)
      formTouchedRef.current = true
      setShowAddressForm(false)
      setAddressDraft(emptyAddressDraft())
      notifySuccess('Đã lưu địa chỉ mới.')
    } catch (err) {
      const msg = friendlyDataError(err)
      setAddressFormError(msg)
      notifyError(msg)
    } finally {
      setAddressBusy(false)
    }
  }

  const submitCheckout = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const submittedAt = nowMs()
    const fresh = evaluateErrors(submittedAt)
    const freshHasErrors = Object.values(fresh.errors).some(Boolean)
    setNowMs(submittedAt)
    setAttempted(true)
    setSubmitError(null)
    if (freshHasErrors || deliveryBlocked) {
      if (freshHasErrors) {
        const firstError = REQUIRED_FIELD_ORDER.find((key) => fresh.errors[key])
        if (firstError) {
          requestAnimationFrame(() => {
            const target = formRef.current?.querySelector<HTMLElement>(
              `[data-field="${firstError}"]`,
            )
            if (!target) return
            target.focus({ preventScroll: true })
            if (typeof target.scrollIntoView === 'function') {
              target.scrollIntoView({ behavior: 'smooth', block: 'center' })
            }
          })
        }
      }
      return
    }

    setSubmitting(true)
    // Một khoá cho tất cả lần bấm trong cùng lần mua; bấm lặp không tạo đơn thứ hai.
    idempotencyRef.current ??= newIdempotencyKey()

    try {
      // "Tại quầy" là tiền mặt; schema chỉ có cash | momo (BR-36).
      const payment = paymentMethod === 'momo' ? 'momo' : 'cash'
      const phone = normalizePhone(fields.phone) ?? fields.phone.trim()

      const placed = await placeOrder({
        type: orderType,
        lines,
        note: fields.orderNote,
        scheduledFor: orderType === 'pickup_scheduled' ? fields.scheduledFor : null,
        paymentMethod: payment,
        contactName: needsContact ? fields.recipient : null,
        contactPhone: needsContact ? phone : null,
        delivery:
          orderType === 'delivery'
            ? {
                address: fields.address.trim(),
                recipientName: fields.recipient.trim(),
                recipientPhone: phone,
                lat: fields.deliveryLat,
                lng: fields.deliveryLng,
                addressId: matchesSelected && selectedAddress ? selectedAddress.id : null,
              }
            : null,
        expectedTotal: totalAmount,
        idempotencyKey: idempotencyRef.current,
        guestToken: customer ? undefined : getGuestToken(),
      })

      clear()
      // `/o/:publicId` là route công khai cho khách theo dõi đơn (không lộ id số).
      navigate(`/o/${placed.publicId}`, { replace: true })
    } catch (err) {
     // Mất phiên: chuyển sang đăng nhập thay vì chỉ hiện thông báo nhỏ.
     if (/JWT|token|Unauthorized|401|LOGIN_REQUIRED/i.test(err instanceof Error ? err.message : String(err))) {
       navigate('/login', { replace: true })
       return
     }
     // BR-06: giá đổi thì quay lại giỏ để khách xác nhận lại.
     if (getRpcErrorCode(err) === 'PRICE_CHANGED') {
        setSubmitError('Giá món vừa thay đổi. Bạn quay lại giỏ để xem giá mới rồi đặt lại.')
      } else if (getRpcErrorCode(err) === 'ITEM_UNAVAILABLE') {
        setSubmitError('Có món vừa hết. Bạn quay lại giỏ để bỏ món đó.')
      } else {
        setSubmitError(friendlyErrorMessage(err))
      }
    } finally {
      setSubmitting(false)
    }
  }

  const leadMin = settings?.pickupMinLeadMin ?? DEFAULT_PICKUP_LEAD_MIN
  const maxAdvanceHours = settings?.pickupMaxAdvanceHours ?? DEFAULT_PICKUP_MAX_ADVANCE_HOURS
  const evaluateErrors = (at: number) => {
    const issue =
      orderType === 'pickup_scheduled'
        ? checkScheduledFor(fields.scheduledFor, leadMin, maxAdvanceHours, at)
        : null
    const result = {
      recipient: needsContact && !fields.recipient.trim(),
      phone: needsContact && !isValidPhone(fields.phone),
      address: orderType === 'delivery' && !fields.address.trim(),
      scheduledFor: issue !== null,
    }
    return {
      errors: result,
      scheduledMessage: issue ? scheduledIssueMessage(issue, leadMin, maxAdvanceHours) : null,
    }
  }
  const { errors, scheduledMessage } = evaluateErrors(nowMsState)
  const hasErrors = Object.values(errors).some(Boolean)
  const missingFieldLabels: string[] = []
  if (errors.recipient) missingFieldLabels.push('tên người nhận')
  if (errors.phone) missingFieldLabels.push('số điện thoại hợp lệ')
  if (errors.scheduledFor) missingFieldLabels.push('thời gian lấy món hợp lệ')
  if (errors.address) missingFieldLabels.push('địa chỉ giao hàng')

  const selectedValue =
    selectedAddressId === null || selectedAddressId === 'custom' ? 'custom' : String(selectedAddressId)

  return (
    <section className="checkout-page" aria-labelledby="checkout-title">
      <header className="checkout-page__header">
        <Link className="checkout-back" to="/menu"><ArrowLeft aria-hidden="true" /> Tiếp tục chọn món</Link>
        <h1 id="checkout-title">Thanh toán</h1>
        <p>Kiểm tra đơn và chọn cách nhận món; quán sẽ báo phí giao và kiểm tra lại tồn món, giá khi nhận đơn.</p>
      </header>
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
        <form ref={formRef} className="checkout-layout" onSubmit={submitCheckout} noValidate>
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
                      <input type="radio" name="paymentMethod" value="counter" checked={paymentMethod === 'counter'} onChange={() => { setPaymentMethod('counter'); }} />
                      <Wallet aria-hidden="true" />
                      <span><strong>Tại quầy</strong><small>Thanh toán khi đến lấy món</small></span>
                    </label>
                    <label className="checkout-payment-option">
                      <input type="radio" name="paymentMethod" value="momo" checked={paymentMethod === 'momo'} onChange={() => { setPaymentMethod('momo'); }} />
                      <Smartphone aria-hidden="true" />
                      <span><strong>MoMo</strong><small>Quán xác nhận thanh toán thủ công</small></span>
                    </label>
                  </>
                ) : (
                  <>
                    <label className="checkout-payment-option">
                      <input type="radio" name="paymentMethod" value="cash" checked={paymentMethod === 'cash'} onChange={() => { setPaymentMethod('cash'); }} />
                      <CreditCard aria-hidden="true" />
                      <span><strong>{orderType === 'delivery' ? 'Tiền mặt khi nhận hàng' : 'Tiền mặt khi lấy'}</strong><small>Thanh toán trực tiếp</small></span>
                    </label>
                    <label className="checkout-payment-option">
                      <input type="radio" name="paymentMethod" value="momo" checked={paymentMethod === 'momo'} onChange={() => { setPaymentMethod('momo'); }} />
                      <Smartphone aria-hidden="true" />
                      <span><strong>MoMo</strong><small>QR chỉ hiện sau khi quán chấp nhận</small></span>
                    </label>
                  </>
                )}
              </div>
              {paymentMethod === 'momo' && (
                <p className="checkout-inline-note" role="status">
                  Mã QR và lời nhắn chuyển khoản sẽ hiện ở trang theo dõi đơn ngay sau khi đặt.
                  Quán xác nhận thanh toán thủ công.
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
                    <input autoComplete="name" data-field="recipient" value={fields.recipient} onChange={(event) => updateField('recipient', event.target.value)} aria-invalid={attempted && errors.recipient} />
                    {attempted && errors.recipient && <small role="alert">Vui lòng nhập tên người nhận.</small>}
                  </label>
                  <label className="checkout-field">
                    <span>Số điện thoại <b aria-hidden="true">*</b></span>
                    <input type="tel" inputMode="tel" autoComplete="tel" data-field="phone" value={fields.phone} onChange={(event) => updateField('phone', event.target.value)} aria-invalid={attempted && errors.phone} />
                    {attempted && errors.phone && <small role="alert">Số điện thoại cần 10 chữ số, bắt đầu bằng 0 (hoặc +84).</small>}
                  </label>
                </div>
              )}
              {orderType === 'pickup_now' && <p className="checkout-inline-note">Lấy tại quán không cần đăng nhập. Đơn không ghi chú vào thẳng hàng đợi của quán; đơn có ghi chú thì quán duyệt trước.</p>}
              {orderType === 'pickup_scheduled' && (
                <div
                  className="checkout-field checkout-field--spaced"
                  data-field="scheduledFor"
                  tabIndex={-1}
                >
                  <span id="scheduled-for-label">Thời gian muốn lấy <b aria-hidden="true">*</b></span>
                  <ScheduledTimePicker
                    value={fields.scheduledFor}
                    onChange={(next) => updateField('scheduledFor', next)}
                    minMs={nowMsState + leadMin * 60_000}
                    maxMs={nowMsState + maxAdvanceHours * 3_600_000}
                    labelledBy="scheduled-for-label"
                    invalid={attempted && errors.scheduledFor}
                  />
                  {attempted && scheduledMessage && <small role="alert">{scheduledMessage}</small>}
                  <small>Định dạng 24 giờ (00–23). Mặc định hôm nay, sau {leadMin} phút; chỉ chọn được từ hiện tại + {leadMin} phút và trong vòng {maxAdvanceHours} giờ tới.</small>
                </div>
              )}
              {orderType === 'delivery' && (
                <>
                  {!customer ? (
                    <p className="checkout-inline-note">
                      Đơn giao cần đăng nhập. <Link to="/login">Đăng nhập</Link> để dùng sổ địa chỉ và điền sẵn thông tin nhận hàng.
                    </p>
                  ) : null}
                  {customer && addressesLoading ? (
                    <p className="checkout-inline-note" role="status">Đang tải sổ địa chỉ…</p>
                  ) : null}
                  {customer && !addressesLoading && addresses.length > 0 ? (
                    <div className="checkout-address-book checkout-field--spaced">
                      <label className="checkout-field">
                        <span>Chọn địa chỉ từ sổ</span>
                        <select
                          value={selectedValue}
                          onChange={(event) => {
                            const value = event.target.value
                            if (value === 'custom') {
                              setSelectedAddressId('custom')
                              return
                            }
                            const next = addresses.find((address) => String(address.id) === value)
                            if (next) applySavedAddress(next)
                          }}
                        >
                          {addresses.map((address) => (
                            <option key={address.id} value={String(address.id)}>
                              {address.label ? `${address.label} — ` : ''}
                              {address.address}
                              {address.is_default ? ' (mặc định)' : ''}
                            </option>
                          ))}
                          <option value="custom">Nhập địa chỉ khác cho đơn này</option>
                        </select>
                      </label>
                      {selectedAddress && !matchesSelected ? (
                        <p className="checkout-inline-note" role="status">
                          Bạn đang nhập khác địa chỉ đã chọn; thông tin này chỉ dùng cho đơn này, không ghi đè sổ địa chỉ.
                        </p>
                      ) : null}
                      {selectedAddress && !isValidLatLng(selectedAddress.lat, selectedAddress.lng) && sameAddressText ? (
                        <p className="checkout-validation-error" role="alert">
                          Địa chỉ này chưa ghim vị trí. Hãy ghim trên bản đồ bên dưới hoặc sửa lại trong sổ địa chỉ.
                        </p>
                      ) : null}
                      {selectedAddress?.locate_note && sameAddressText ? (
                        <p className="checkout-inline-note" role="note">
                          <strong>Ghi chú tìm địa chỉ:</strong> {selectedAddress.locate_note}{' '}
                          <Link to="/account">Sửa trong sổ địa chỉ</Link>
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  {customer && !addressesLoading && addresses.length === 0 && !addressBookError ? (
                    <p className="checkout-inline-note">
                      Sổ địa chỉ còn trống. Bạn nhập địa chỉ bên dưới hoặc bấm Thêm địa chỉ mới để lưu vào sổ.
                    </p>
                  ) : null}
                  {customer ? (
                    <div className="checkout-address-actions checkout-field--spaced">
                      <button
                        type="button"
                        className="button button--secondary"
                        onClick={() => {
                          setAddressFormError(null)
                          setShowAddressForm((open) => !open)
                        }}
                      >
                        <Plus aria-hidden="true" /> {showAddressForm ? 'Đóng thêm địa chỉ' : 'Thêm địa chỉ mới'}
                      </button>
                    </div>
                  ) : null}
                  {addressBookError ? <p className="checkout-validation-error" role="alert">{addressBookError}</p> : null}
                  {showAddressForm && customer ? (
                    <div className="checkout-address-form">
                      <AddressForm
                        title="Thêm địa chỉ giao hàng"
                        submitLabel="Lưu và dùng địa chỉ này"
                        draft={addressDraft}
                        onChange={setAddressDraft}
                        onSubmit={() => void submitNewAddress()}
                        onCancel={() => {
                          setShowAddressForm(false)
                          setAddressFormError(null)
                          setAddressDraft(emptyAddressDraft())
                        }}
                        busy={addressBusy}
                        shopLat={settings?.shopLat ?? null}
                        shopLng={settings?.shopLng ?? null}
                        maxKm={settings?.deliveryMaxKm ?? null}
                        customerName={customer.display_name}
                        customerPhone={customer.phone}
                        requirePin
                        embedded
                      />
                    </div>
                  ) : null}
                  {addressFormError ? <p className="checkout-validation-error" role="alert">{addressFormError}</p> : null}
                  <div className="address-field checkout-field--spaced">
                    <label className="checkout-field">
                      <span>Địa chỉ giao hàng <b aria-hidden="true">*</b></span>
                      <textarea autoComplete="street-address" rows={2} data-field="address" value={fields.address} onChange={(event) => updateAddressText(event.target.value)} aria-invalid={attempted && errors.address} placeholder="Số nhà, đường, phường/xã, quận/huyện" />
                      {attempted && errors.address && <small role="alert">Vui lòng nhập địa chỉ giao hàng.</small>}
                    </label>
                    <AddressSuggestions
                      query={fields.address}
                      searchTick={addressSuggestTick}
                      onSelect={applySuggestedAddress}
                      shopLat={settings?.shopLat ?? null}
                      shopLng={settings?.shopLng ?? null}
                    />
                  </div>
                  <div className="checkout-field checkout-field--spaced">
                    <span>Ghim vị trí giao hàng <b aria-hidden="true">*</b></span>
                    <MapPicker
                      lat={fields.deliveryLat}
                      lng={fields.deliveryLng}
                      shopLat={settings?.shopLat ?? null}
                      shopLng={settings?.shopLng ?? null}
                      onChange={updateDeliveryPin}
                    />
                  </div>
                  {deliveryNote ? (
                    <div
                      className={`checkout-distance-note${deliveryNote.tone === 'ok' ? ' is-ok' : deliveryNote.tone === 'error' ? ' is-error' : ''}`}
                      role={deliveryNote.tone === 'error' ? 'alert' : 'status'}
                    >
                      <span>{deliveryNote.text}</span>
                      {deliveryNote.tone === 'error' && (settingsState === 'error' || settings === null) ? (
                        <button
                          type="button"
                          className="button button--secondary checkout-distance-note__retry"
                          onClick={() => void retrySettings()}
                        >
                          Thử lại
                        </button>
                      ) : null}
                    </div>
                  ) : null}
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
              {attempted && hasErrors && (
                <p className="checkout-submit-error" role="alert">
                  Vui lòng kiểm tra các trường bắt buộc ở trên: {missingFieldLabels.join(', ')}.
                </p>
              )}
              {submitError && <p className="checkout-submit-error" role="alert">{submitError}</p>}
              <button type="submit" className="button button--primary button--block" disabled={hasUnavailable || hasUnconfirmedPrice || submitting || deliveryBlocked} aria-describedby="checkout-backend-note">
                {submitting ? 'Đang gửi đơn…' : isRequest ? 'Gửi yêu cầu cho quán' : 'Đặt hàng'}
              </button>
              <p id="checkout-backend-note" className="checkout-backend-note" role="note">Giá và tổng tiền do máy chủ tính lại khi nhận đơn. Đơn hẹn giờ và đơn giao đi luôn cần quán duyệt trước.</p>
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
            {orderType === 'delivery' && (
              <p className="checkout-summary__note">
                {deliveryDistance !== null ? `Khoảng cách tạm tính ${formatDistanceKm(deliveryDistance)}. ` : ''}
                Phí giao hàng chưa được tính và sẽ do quán đề xuất.
              </p>
            )}
          </aside>
        </form>
      )}

      {submitError ? (
        <div className="admin-dialog-overlay" role="presentation" onClick={() => setSubmitError(null)}>
          <div className="admin-dialog" role="dialog" aria-modal="true" aria-labelledby="checkout-error-title" onClick={(event) => event.stopPropagation()}>
            <div className="admin-dialog__head">
              <h2 id="checkout-error-title" className="admin-dialog__title">Không đặt được đơn</h2>
              <button type="button" className="icon-button" aria-label="Đóng" onClick={() => setSubmitError(null)}>
                <X aria-hidden="true" />
              </button>
            </div>
            <p className="admin-dialog__desc">{submitError}</p>
            <div className="admin-dialog__actions">
              <button type="button" className="button button--primary" onClick={() => setSubmitError(null)}>
                Đóng
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  )
}
