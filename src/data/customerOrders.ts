import { supabase } from '@/lib/supabase'
import { getCurrentCustomer } from './customerAuth'
import { bumpTable, cachedFetch } from './cache'

/**
 * Một đơn nhìn từ phía khách, tra theo `public_id` (uuid) — không lộ id số.
 *
 * Dùng RPC `get_order_by_public_id` chứ không query bảng: RLS `own_select` chỉ
 * cho khách đã đăng nhập đọc đơn của mình, nên **vãng lai** đặt tại quán sẽ
 * không mở được link nếu đọc thẳng bảng (BR-52).
 */
export type CustomerOrderItem = {
  id: number
  productName: string
  unitPrice: number
  quantity: number
  lineTotal: number
  note: string | null
  variants: string[]
}

export type CustomerOrder = {
  id: number
  publicId: string
  code: string
  type: string
  status: string
  paymentMethod: string
  paymentStatus: string
  note: string | null
  total: number
  subtotal: number
  deliveryFee: number
  /** FR-15: quán đã gửi đề xuất phí/giá và đang chờ khách trả lời (C-06). */
  awaitingCustomer: boolean
  /** FR-15/BR-21: khách đã đồng ý; đơn vẫn `request` tới khi quán duyệt. */
  customerConfirmedAt: string | null
  adjustmentAmount: number
  adjustmentNote: string | null
  /** FR-16/BR-30: quán đã chuyển đơn sang Messenger, khách cần nội dung để gửi. */
  messengerHandoffAt: string | null
  deliveryAddress: string | null
  /** FR-16: tên người nhận, cần cho nội dung gửi Messenger. */
  recipientName: string | null
  /** FR-14/BR-23: khách đã gửi yêu cầu huỷ, quán chưa quyết định. */
  cancelRequestedAt: string | null
  cancelRequestReason: string | null
  cancelRequestLate: boolean
  createdAt: string
  approvedAt: string | null
  readyAt: string | null
  completedAt: string | null
  cancelledAt: string | null
  cancelReason: string | null
  estimatedReadyAt: string | null
  items: CustomerOrderItem[]
}

type RawItem = {
  id: number
  product_name: string
  unit_price: number
  quantity: number
  line_total: number
  note: string | null
  parent_item_id: number | null
  variants: { group_name: string; choice_name: string }[] | null
}

type RawOrder = {
  id: number
  public_id: string
  code: string
  type: string
  status: string
  payment_method: string
  payment_status: string
  note: string | null
  subtotal: number
  delivery_fee: number
  adjustment_amount?: number | null
  adjustment_note?: string | null
  awaiting_customer?: boolean | null
  customer_confirmed_at?: string | null
  total: number
  delivery_address: string | null
  delivery_recipient_name?: string | null
  created_at: string
  estimated_ready_at: string | null
  approved_at: string | null
  ready_at: string | null
  completed_at: string | null
  cancelled_at: string | null
  cancel_reason: string | null
  messenger_handoff_at?: string | null
  cancel_requested_at?: string | null
  cancel_request_reason?: string | null
  cancel_request_late?: boolean | null
  items: RawItem[]
}

function toCustomerOrder(raw: RawOrder): CustomerOrder {
  const rows = raw.items ?? []

  // BR-01: topping là dòng con. Gộp vào món cha để khách thấy
  // "Kimbap · Phô mai ×2" thay vì hai dòng rời rạc.
  const childrenOf = new Map<number, RawItem[]>()
  for (const row of rows) {
    if (row.parent_item_id == null) continue
    const list = childrenOf.get(row.parent_item_id) ?? []
    list.push(row)
    childrenOf.set(row.parent_item_id, list)
  }

  const items: CustomerOrderItem[] = rows
    .filter((row) => row.parent_item_id == null)
    .map((row) => {
      const variants = (row.variants ?? []).map(
        (variant) => `${variant.group_name}: ${variant.choice_name}`,
      )
      for (const topping of childrenOf.get(row.id) ?? []) {
        variants.push(`${topping.product_name} ×${topping.quantity}`)
      }
      return {
        id: row.id,
        productName: row.product_name,
        unitPrice: row.unit_price,
        quantity: row.quantity,
        lineTotal: row.line_total,
        note: row.note,
        variants,
      }
    })

  return {
    id: raw.id,
    publicId: raw.public_id,
    code: raw.code,
    type: raw.type,
    status: raw.status,
    paymentMethod: raw.payment_method,
    paymentStatus: raw.payment_status,
    note: raw.note,
    total: raw.total,
    subtotal: raw.subtotal,
    deliveryFee: raw.delivery_fee,
    awaitingCustomer: raw.awaiting_customer ?? false,
    customerConfirmedAt: raw.customer_confirmed_at ?? null,
    adjustmentAmount: raw.adjustment_amount ?? 0,
    adjustmentNote: raw.adjustment_note ?? null,
    deliveryAddress: raw.delivery_address,
    recipientName: raw.delivery_recipient_name ?? null,
    cancelRequestedAt: raw.cancel_requested_at ?? null,
    cancelRequestReason: raw.cancel_request_reason ?? null,
    cancelRequestLate: raw.cancel_request_late ?? false,
    createdAt: raw.created_at,
    approvedAt: raw.approved_at,
    readyAt: raw.ready_at,
    completedAt: raw.completed_at,
    cancelledAt: raw.cancelled_at,
    cancelReason: raw.cancel_reason,
    messengerHandoffAt: raw.messenger_handoff_at ?? null,
    estimatedReadyAt: raw.estimated_ready_at,
    items,
  }
}

export async function fetchOrderByPublicId(publicId: string): Promise<CustomerOrder | null> {
  const { data, error } = await supabase.rpc('get_order_by_public_id', { p_public_id: publicId })
  if (error) throw new Error(error.message)
  if (!data) return null
  return toCustomerOrder(data as RawOrder)
}

/** Đọc đơn của chính khách theo id số (RLS own_select). Dùng cho tham chiếu đơn trong chat. */
export async function fetchCustomerOrderById(orderId: number): Promise<CustomerOrder | null> {
  const { data, error } = await supabase
    .from('orders')
    .select('*, items:order_items(*, variants:order_item_variants(group_name, choice_name))')
    .eq('id', orderId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  return toCustomerOrder(data as unknown as RawOrder)
}

/**
 * FR-12: danh sách đơn của khách đang đăng nhập.
 *
 * Đọc thẳng bảng `orders` (RLS `own_select` lọc theo `auth.uid()`), khác với
 * `fetchOrderByPublicId` dùng RPC cho link chia sẻ của vãng lai.
 */
export async function fetchCustomerOrders(): Promise<CustomerOrder[]> {
  const customer = await getCurrentCustomer()
  if (!customer) throw new Error('LOGIN_REQUIRED')

  return cachedFetch(
    `orders:customer:${customer.id}`,
    async () => {
      const { data, error } = await supabase
        .from('orders')
        .select('*, items:order_items(*, variants:order_item_variants(group_name, choice_name))')
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) throw new Error(error.message)
      return (data ?? []).map((row) => toCustomerOrder(row as unknown as RawOrder))
    },
    { tables: ['orders'], ttlMs: 30_000 },
  )
}

/**
 * FR-17/BR-39: khách báo đã chuyển khoản MoMo.
 *
 * Chỉ đổi `unpaid -> claimed`; quán vẫn là bên xác nhận tiền về (A-03). RPC chặn
 * đơn của người khác, đơn tiền mặt, và đơn còn `request`.
 */
export async function claimPaymentByPublicId(publicId: string): Promise<void> {
  // RPC nhận `order_id` số, còn khách chỉ giữ `public_id` (không lộ id tuần tự).
  const order = await fetchOrderByPublicId(publicId)
  if (!order) throw new Error('NOT_FOUND')

  const { error } = await supabase.rpc('customer_claim_payment', { p_order_id: order.id })
  if (error) throw new Error(error.message)
  bumpTable('orders')
}

/**
 * FR-15/BR-29: khách đồng ý hoặc từ chối đề xuất phí/giá của quán.
 *
 * `p_accept = true` chỉ xác nhận đề xuất: đơn **vẫn `request`** cho tới khi quán
 * Chấp nhận (BR-21), và hạn duyệt của quán tính lại từ lúc này (BR-22).
 * `p_accept = false` huỷ đơn với lý do `customer_rejected_proposal`.
 * RPC trả `ALREADY_RESPONDED` nếu khách đã trả lời rồi.
 */
export async function respondToProposal(
  publicId: string,
  accept: boolean,
  note?: string,
): Promise<void> {
  const order = await fetchOrderByPublicId(publicId)
  if (!order) throw new Error('NOT_FOUND')

  const { error } = await supabase.rpc('customer_respond_proposal', {
    p_order_id: order.id,
    p_accept: accept,
    p_note: note,
  })
  if (error) throw new Error(error.message)
  bumpTable('orders')
}

/**
 * FR-14/BR-23: khách xin huỷ đơn kèm lý do. Chỉ ghi nhận yêu cầu — quán quyết
 * định bằng `admin_resolve_cancel_request`, nên đơn **không** đổi trạng thái.
 *
 * RPC có từ migration `20261209103000`, đã áp lên DEV và sinh lại types.
 */
export async function requestCancelByPublicId(publicId: string, reason: string): Promise<void> {
  const order = await fetchOrderByPublicId(publicId)
  if (!order) throw new Error('NOT_FOUND')

  const { error } = await supabase.rpc('customer_request_cancel', {
    p_order_id: order.id,
    p_reason: reason,
  })
  if (error) throw new Error(error.message)
  bumpTable('orders')
}
