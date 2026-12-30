import type { OrderDetail, OrderItemWithVariants } from '@/data/orders'
import { formatDateTime, formatTime } from '@/lib/datetime'
import { formatVnd } from '@/lib/money'
import { paymentMethodLabel } from '@/lib/payment'

/** Nhãn 4 trạng thái thanh toán theo BR-39. */
export const BILL_PAYMENT_LABELS: Record<string, string> = {
  unpaid: 'Chưa thu',
  claimed: 'Khách báo đã chuyển',
  paid: 'Đã thu',
  refunded: 'Đã hoàn',
}

const TYPE_LABELS: Record<string, string> = {
  pickup_now: 'Lấy ngay',
  pickup_scheduled: 'Hẹn giờ',
  delivery: 'Giao đi',
  dine_in: 'Tại quán',
}

export type BillItem = {
  qty: number
  name: string
  /** Lựa chọn, topping, ghi chú món gộp trong một chuỗi ngắn để in gọn. */
  detail: string
  /** Thành tiền gồm cả topping con (vì tạm tính cộng cả topping). */
  amount: number
}

export type BillDoc = {
  code: string
  typeLabel: string
  createdAt: string
  timeLabel: string
  customerName: string
  customerPhone: string
  deliveryRecipient: string
  deliveryAddress: string
  locateNote: string
  items: BillItem[]
  subtotal: number
  deliveryFee: number | null
  adjustments: { label: string; amount: number }[]
  total: number
  payment: string
  note: string | null
}

function itemDetail(item: OrderItemWithVariants): string {
  const parts: string[] = []
  const choices = item.variants
    .map((variant) => variant.choice_name)
    .filter(Boolean)
    .join(' · ')
  if (choices) parts.push(choices)
  for (const topping of item.toppings) {
    const qty = topping.quantity > 1 ? ` x${topping.quantity}` : ''
    const note = topping.note?.trim() ? ` (${topping.note.trim()})` : ''
    parts.push(`+ ${topping.product_name}${qty}${note}`)
  }
  if (item.note?.trim()) parts.push(`Ghi chú: ${item.note.trim()}`)
  return parts.join(' · ')
}

function deliveryTimeLabel(order: OrderDetail): string {
  if (order.type === 'delivery') {
    const at = order.scheduled_for ?? order.estimated_ready_at
    return at ? `Giao ${formatTime(at)}` : ''
  }
  if (order.scheduled_for) return `Hẹn ${formatTime(order.scheduled_for)}`
  const at = order.estimated_ready_at
  return at ? `Nhận ${formatTime(at)}` : ''
}

/**
 * Dựng dữ liệu hoá đơn từ chi tiết đơn (FR-51): đủ thông tin cho khách nhưng
 * KHÔNG gồm ghi chú nội bộ và cờ cần chú ý.
 */
export function buildBill(order: OrderDetail): BillDoc {
  const items: BillItem[] = order.items.map((item) => ({
    qty: item.quantity,
    name: item.product_name,
    detail: itemDetail(item),
    amount: item.line_total + item.toppings.reduce((sum, topping) => sum + topping.line_total, 0),
  }))

  const adjustments =
    order.adjustments.length > 0
      ? order.adjustments.map((adjustment) => ({
          label: adjustment.label,
          amount: adjustment.amount,
        }))
      : order.adjustment_amount !== 0
        ? [
            {
              label: order.adjustment_note?.trim() || 'Điều chỉnh',
              amount: order.adjustment_amount,
            },
          ]
        : []

  const showDeliveryFee = order.type === 'delivery' || order.delivery_fee > 0

  return {
    code: order.code,
    typeLabel: TYPE_LABELS[order.type] ?? order.type,
    createdAt: formatDateTime(order.created_at),
    timeLabel: deliveryTimeLabel(order),
    customerName: order.contact_name?.trim() ?? '',
    customerPhone: order.contact_phone?.trim() ?? '',
    deliveryRecipient:
      order.type === 'delivery'
        ? [order.delivery_recipient_name?.trim(), order.delivery_recipient_phone?.trim()]
            .filter(Boolean)
            .join(' · ')
        : '',
    deliveryAddress: order.type === 'delivery' ? (order.delivery_address?.trim() ?? '') : '',
    locateNote: order.type === 'delivery' ? (order.address_locate_note?.trim() ?? '') : '',
    items,
    subtotal: order.subtotal,
    deliveryFee: showDeliveryFee ? order.delivery_fee : null,
    adjustments,
    total: order.total,
    payment: `${paymentMethodLabel(order.payment_method)} · ${BILL_PAYMENT_LABELS[order.payment_status] ?? order.payment_status}`,
    note: order.note?.trim() || null,
  }
}

/** "−5.000đ" / "+5.000đ" cho khoản phụ thu hoặc giảm giá. */
export function formatSignedVnd(amount: number): string {
  if (amount < 0) return `−${formatVnd(Math.abs(amount))}`
  return `+${formatVnd(amount)}`
}

/** Tên tệp ảnh hoá đơn: hoa-don-<mã đơn an toàn>.png */
export function billFileName(code: string): string {
  const safe = code
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `hoa-don-${safe || 'don'}.png`
}
