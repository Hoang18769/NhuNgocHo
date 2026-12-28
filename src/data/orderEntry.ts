import type { PaymentMethod } from '@/lib/payment'
import { supabase } from '@/lib/supabase'

/** Dữ liệu gửi RPC `admin_create_order` (FR-50 / AC-30 / D-55, D-57). */
export type AdminOrderToppingPayload = {
  product_id: number
  qty: number
  note?: string
}

export type AdminOrderItemPayload = {
  product_id: number
  qty: number
  note?: string
  choice_ids?: number[]
  toppings?: AdminOrderToppingPayload[]
}

/** Một dòng phụ thu/giảm giá: amount có dấu (âm = giảm). */
export type AdminOrderAdjustmentPayload = {
  label: string
  amount: number
}

export type AdminCreateOrderInput = {
  items: AdminOrderItemPayload[]
  note: string | null
  contact_name: string | null
  adjustments: AdminOrderAdjustmentPayload[]
  payment_method: PaymentMethod
  paid: boolean
  complete: boolean
  idempotency_key: string
}

export type CreatedOrder = {
  orderId: number
  publicId: string
  code: string
  status: 'request' | 'new' | 'completed' | 'cancelled'
  total: number
}

/**
 * Quán bấm đơn nhanh: máy chủ tự tính giá, sinh mã đơn, ghi audit
 * `order_events` actor admin. Trả đơn vừa tạo (hoặc đơn cũ nếu trùng khoá
 * idempotency — chống bấm đúp/gửi lại sau lỗi mạng).
 *
 * Gửi `p_adjustments` để PostgREST chọn overload nhiều dòng phụ thu
 * (D-57); overload 9 tham số cũ vẫn giữ cho bản deploy cũ.
 */
export async function createAdminOrder(input: AdminCreateOrderInput): Promise<CreatedOrder> {
  const { data, error } = await supabase.rpc('admin_create_order', {
    p_items: input.items,
    p_adjustments: input.adjustments,
    p_note: input.note ?? undefined,
    p_contact_name: input.contact_name ?? undefined,
    p_payment_method: input.payment_method,
    p_paid: input.paid,
    p_complete: input.complete,
    p_idempotency_key: input.idempotency_key,
  })
  if (error) throw new Error(error.message)
  const row = Array.isArray(data) ? data[0] : data
  if (!row) throw new Error('Không nhận được đơn vừa lưu.')
  return {
    orderId: row.order_id,
    publicId: row.public_id,
    code: row.code,
    status: row.status,
    total: row.total,
  }
}
