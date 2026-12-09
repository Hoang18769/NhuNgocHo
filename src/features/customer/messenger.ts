import { formatVnd } from '@/lib/money'

/**
 * FR-16/BR-30: nội dung đơn để khách sao chép gửi qua Messenger.
 *
 * BR-30: quán chuyển sang Messenger, khách gửi nội dung đơn. Hệ thống **không**
 * lưu nội dung thoả thuận, chỉ cung cấp chuỗi để khách dán. Vì vậy hàm này thuần,
 * không gọi mạng.
 *
 * Cần đủ để quán nhận ra đơn và báo giá: mã đơn, món kèm lựa chọn/topping/ghi chú,
 * địa chỉ và SĐT người nhận, tổng tạm tính. Không đưa `public_id` ra ngoài —
 * khách chỉ cần mã đơn.
 */
export type MessengerOrder = {
  code: string
  type: string
  deliveryAddress: string | null
  note: string | null
  subtotal: number
  deliveryFee: number
  adjustmentAmount: number
  total: number
  items: {
    productName: string
    quantity: number
    lineTotal: number
    variants: string[]
    note: string | null
  }[]
  recipientName?: string | null
}

const TYPE_LABELS: Record<string, string> = {
  pickup_now: 'Lấy tại quán',
  pickup_scheduled: 'Hẹn giờ lấy',
  delivery: 'Giao đi',
  dine_in: 'Ăn tại quán',
}

export function buildMessengerText(order: MessengerOrder): string {
  const lines: string[] = []

  lines.push(`Đơn ${order.code} - ${TYPE_LABELS[order.type] ?? order.type}`)
  lines.push('')

  lines.push('Món:')
  for (const item of order.items) {
    const variants = item.variants.length ? ` (${item.variants.join(', ')})` : ''
    lines.push(`- ${item.productName} ×${item.quantity}${variants}: ${formatVnd(item.lineTotal)}`)
    if (item.note) lines.push(`  Ghi chú: ${item.note}`)
  }

  if (order.note) {
    lines.push('')
    lines.push(`Ghi chú đơn: ${order.note}`)
  }

  lines.push('')
  if (order.type === 'delivery') {
    if (order.recipientName) lines.push(`Người nhận: ${order.recipientName}`)
    if (order.deliveryAddress) lines.push(`Địa chỉ: ${order.deliveryAddress}`)
  }

  lines.push(`Tạm tính: ${formatVnd(order.subtotal)}`)
  // BR-26: khách chỉ thấy "Quán sẽ báo" trước khi quán chốt phí.
  if (order.deliveryFee > 0) lines.push(`Phí giao: ${formatVnd(order.deliveryFee)}`)
  if (order.adjustmentAmount !== 0) lines.push(`Điều chỉnh: ${formatVnd(order.adjustmentAmount)}`)
  lines.push(`Tổng: ${formatVnd(order.total)}`)

  return lines.join('\n')
}
