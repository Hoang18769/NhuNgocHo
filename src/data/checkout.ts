import { supabase } from '@/lib/supabase'
import type { CartLine } from '@/features/cartModel'
import type { OrderStatus } from '@/data/orders'
import { bumpTable } from './cache'

/**
 * FR-09/FR-10: khách đặt đơn qua `place_order`. Server tính lại toàn bộ giá
 * (NFR-01), nên client chỉ gửi món + lựa chọn + topping + số lượng + ghi chú.
 *
 * BR-01: topping gửi riêng trong `toppings[]` vì server ghi chúng thành dòng con
 * có giá riêng, không gộp vào giá món.
 */
export type PlaceOrderInput = {
  type: 'pickup_now' | 'pickup_scheduled' | 'delivery'
  lines: CartLine[]
  note?: string | null
  scheduledFor?: string | null
  paymentMethod: 'cash' | 'momo'
  contactName?: string | null
  contactPhone?: string | null
  delivery?: {
    address: string
    recipientName: string
    recipientPhone: string
    lat?: number | null
    lng?: number | null
    addressId?: number | null
  } | null
  /** Số tiền khách đã thấy; server lệch thì trả PRICE_CHANGED (BR-06). */
  expectedTotal: number
  /** Khoá chống gửi trùng cho một lần bấm (FR-10). */
  idempotencyKey: string
  /** Token thiết bị khách vãng lai: gắn vào đơn sau khi tạo để nhận push (D-52). */
  guestToken?: string | null
}

export type PlacedOrder = {
  orderId: number
  publicId: string
  code: string
  status: OrderStatus
  total: number
  estimatedReadyAt: string | null
  requestReasons: string[]
}

type RpcItem = {
  product_id: number
  qty: number
  note?: string
  choice_ids?: number[]
  toppings?: { product_id: number; qty: number }[]
}

/**
 * Chuyển giỏ ở client thành mảng `p_items` của `place_order`.
 * Giỏ lưu chung `choices` với `kind` phân biệt variant (id lựa chọn) và
 * topping (id sản phẩm) — xem `cartModel.CartChoice`.
 */
export function toRpcItems(lines: CartLine[]): RpcItem[] {
  return lines.map((line) => {
    // `kind` optional trong CartChoice; mặc định coi là variant (đúng cho dữ liệu cũ).
    const isTopping = (choice: CartLine['choices'][number]) => choice.kind === 'topping'
    const variants = line.choices.filter((choice) => !isTopping(choice))
    const toppings = line.choices.filter(isTopping)

    const item: RpcItem = {
      product_id: line.productId,
      qty: line.quantity,
    }
    if (line.note.trim()) item.note = line.note.trim()
    if (variants.length > 0) item.choice_ids = variants.map((choice) => choice.id)
    if (toppings.length > 0) {
      item.toppings = toppings.map((choice) => ({
        product_id: choice.id,
        qty: choice.quantity ?? 1,
      }))
    }
    return item
  })
}

/** Sinh khoá chống gửi trùng; một khoá cho một lần bấm, không dùng lại. */
export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export async function placeOrder(input: PlaceOrderInput): Promise<PlacedOrder> {
  const args = {
    p_type: input.type,
    p_items: toRpcItems(input.lines),
    p_note: input.note?.trim() ? input.note.trim() : undefined,
    p_scheduled_for: input.scheduledFor
      ? (() => {
          const raw = String(input.scheduledFor).trim()
          const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw) ? `${raw}:00` : raw
          const parsed = new Date(normalized)
          if (Number.isNaN(parsed.getTime())) throw new Error('SCHEDULED_TIME_INVALID')
          return parsed.toISOString()
        })()
      : undefined,
    p_payment_method: input.paymentMethod,
    p_idempotency_key: input.idempotencyKey,
    p_contact_name: input.contactName ?? undefined,
    p_contact_phone: input.contactPhone ?? undefined,
    p_delivery_address: input.delivery?.address,
    p_delivery_recipient_name: input.delivery?.recipientName,
    p_delivery_recipient_phone: input.delivery?.recipientPhone,
    p_delivery_lat: input.delivery?.lat ?? undefined,
    p_delivery_lng: input.delivery?.lng ?? undefined,
    p_address_id: input.delivery?.addressId ?? undefined,
    p_expected_total: input.expectedTotal,
  }

  const { data, error } = await supabase.rpc('place_order', args)
  if (error) throw new Error(error.message)

  // place_order trả composite (một dòng) hoặc mảng tuỳ cách PostgREST bọc.
  const row = (Array.isArray(data) ? data[0] : data) as
    | {
        order_id: number
        public_id: string
        code: string
        status: OrderStatus
        total: number
        estimated_ready_at: string | null
        request_reasons: string[] | null
      }
    | null

  if (!row) throw new Error('Không nhận được đơn từ máy chủ.')

  // D-52: đơn vãng lai gắn guest_token để trigger gửi push trạng thái đơn.
  // Lỗi gắn token không làm hỏng đơn đã tạo (khách vẫn theo dõi bằng mã đơn).
  if (input.guestToken) {
    try {
      await supabase.rpc('guest_attach_order_token', {
        p_public_id: row.public_id,
        p_guest_token: input.guestToken,
      })
    } catch {
      // Bỏ qua; đơn đã được tạo thành công.
    }
  }

  // Danh sách đơn của khách đang cache: đơn vừa tạo phải hiện ngay, không chờ realtime.
  bumpTable('orders')

  return {
    orderId: row.order_id,
    publicId: row.public_id,
    code: row.code,
    status: row.status,
    total: row.total,
    estimatedReadyAt: row.estimated_ready_at,
    requestReasons: row.request_reasons ?? [],
  }
}
