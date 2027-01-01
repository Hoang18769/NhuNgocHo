import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'

export type Order = Database['public']['Tables']['orders']['Row']
export type OrderItem = Database['public']['Tables']['order_items']['Row']
export type OrderItemVariant = Database['public']['Tables']['order_item_variants']['Row']
export type OrderEvent = Database['public']['Tables']['order_events']['Row']
export type OrderAdjustment = Database['public']['Tables']['order_adjustments']['Row']
export type OrderStatus = Database['public']['Enums']['order_status']
export type OrderType = Database['public']['Enums']['order_type']

/** Món kèm lựa chọn đã chọn, và topping là các dòng con (BR-01). */
export type OrderItemWithVariants = OrderItem & {
  variants: OrderItemVariant[]
  toppings: OrderItem[]
}

export type OrderWithItems = Order & { items: OrderItemWithVariants[] }

/**
 * A-03: đơn kèm ghi chú tìm địa chỉ tra từ sổ địa chỉ theo `orders.address_id`
 * và các dòng phụ thu/giảm giá (D-57; đơn cũ không có dòng nào thì dùng
 * `orders.adjustment_amount`/`adjustment_note`).
 */
export type OrderDetail = OrderWithItems & {
  address_locate_note: string | null
  adjustments: OrderAdjustment[]
}

/**
 * FR-23: mỗi dòng đơn phải có lựa chọn đã chụp và topping con. Topping là dòng
 * riêng có `parent_item_id` (BR-01) nên lấy toàn bộ dòng rồi gắn con vào cha ở client;
 * nhúng lồng nhiều tầng qua PostgREST khó đọc và dễ gãy khi schema đổi.
 */
const ORDER_SELECT =
  '*, order_items(*, order_item_variants(*))'

type RawOrderItem = OrderItem & { order_item_variants: OrderItemVariant[] | null }

export function toOrderWithItems(row: Record<string, unknown>): OrderWithItems {
  const { order_items: rawItems, ...order } = row
  const items = (rawItems as RawOrderItem[] | null) ?? []

  const parents: OrderItemWithVariants[] = []
  const childrenByParent = new Map<number, OrderItem[]>()

  for (const { order_item_variants: variants, ...item } of items) {
    if (item.parent_item_id === null) {
      parents.push({ ...item, variants: variants ?? [], toppings: [] })
    } else {
      const list = childrenByParent.get(item.parent_item_id) ?? []
      list.push(item)
      childrenByParent.set(item.parent_item_id, list)
    }
  }

  for (const parent of parents) {
    parent.toppings = childrenByParent.get(parent.id) ?? []
  }

  return { ...(order as Order), items: parents }
}

/**
 * Hàng đợi đơn cho A-02. Đọc trực tiếp bảng orders (admin có RLS admin_all);
 * mọi thay đổi trạng thái phải qua RPC ở §3.2 để giữ E-13.
 */
export async function fetchOrderQueue(statuses: OrderStatus[]): Promise<OrderWithItems[]> {
  const { data, error } = await supabase
    .from('orders')
    .select(ORDER_SELECT)
    .in('status', statuses)
    .order('created_at', { ascending: true })
    .limit(200)
  if (error) throw new Error(error.message)

  return (data ?? []).map((row) => toOrderWithItems(row as Record<string, unknown>))
}

/** Đơn gần đây (completed/cancelled trong 24 giờ). */
export async function fetchRecentOrders(): Promise<OrderWithItems[]> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const { data, error } = await supabase
    .from('orders')
    .select(ORDER_SELECT)
    .in('status', ['completed', 'cancelled'])
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw new Error(error.message)
  return (data ?? []).map((row) => toOrderWithItems(row as Record<string, unknown>))
}

export async function fetchOrder(id: number): Promise<OrderDetail> {
  const { data, error } = await supabase
    .from('orders')
    .select(ORDER_SELECT)
    .eq('id', id)
    .single()
  if (error || !data) throw new Error(error?.message ?? 'Không tìm thấy đơn.')
  const order = toOrderWithItems(data as Record<string, unknown>)

  // FR-07/BR-50: `locate_note` chỉ nằm trên `customer_addresses` (D-43), chưa có
  // cột snapshot trên `orders`. A-03 tra theo `address_id`; lỗi/không còn địa chỉ
  // thì bỏ trống thay vì làm hỏng màn chi tiết đơn.
  let addressLocateNote: string | null = null
  if (order.address_id !== null) {
    const { data: address } = await supabase
      .from('customer_addresses')
      .select('locate_note')
      .eq('id', order.address_id)
      .maybeSingle()
    addressLocateNote = address?.locate_note ?? null
  }

  // D-57: các khoản phụ thu/giảm giá chi tiết của đơn bấm nhanh; đơn cũ
  // không có dòng nào nên màn chi tiết fallback về adjustment_amount/note.
  const { data: adjustmentRows, error: adjustmentError } = await supabase
    .from('order_adjustments')
    .select('*')
    .eq('order_id', order.id)
    .order('sort_order', { ascending: true })
    .order('id', { ascending: true })
  if (adjustmentError) throw new Error(adjustmentError.message)

  return {
    ...order,
    address_locate_note: addressLocateNote,
    adjustments: adjustmentRows ?? [],
  }
}

export async function fetchOrderEvents(orderId: number): Promise<OrderEvent[]> {
  const { data, error } = await supabase
    .from('order_events')
    .select('*')
    .eq('order_id', orderId)
    .order('created_at', { ascending: true })
  if (error) throw new Error(error.message)
  return data ?? []
}

// ---- Chat theo đơn (A-02/A-03 mở A-10 kèm ngữ cảnh đơn) ----
export type OrderConversation = Database['public']['Tables']['conversations']['Row']

export type OrderChatContact =
  | { kind: 'customer'; customerId: number }
  | { kind: 'guest'; guestToken: string }

/** Khách của đơn có thể nhận chat: tài khoản, hoặc mã khách vãng lai gắn lúc đặt đơn. */
export function orderChatContact(
  order: Pick<Order, 'customer_id' | 'guest_token'>,
): OrderChatContact | null {
  if (order.customer_id != null) return { kind: 'customer', customerId: order.customer_id }
  const guestToken = order.guest_token?.trim()
  if (guestToken) return { kind: 'guest', guestToken }
  return null
}

/** Tìm hội thoại đã có của khách theo đơn (không tạo mới). */
export async function findOrderConversation(
  contact: OrderChatContact,
): Promise<OrderConversation | null> {
  const query = supabase.from('conversations').select('*')
  const filtered =
    contact.kind === 'customer'
      ? query.eq('customer_id', contact.customerId)
      : query.eq('guest_token', contact.guestToken)
  const { data, error } = await filtered.limit(1)
  if (error) throw new Error(error.message)
  return ((data ?? [])[0] as OrderConversation | undefined) ?? null
}

/**
 * Tạo hội thoại cho khách của đơn nếu chưa có để quán chủ động nhắn trước.
 * Quyền admin đã có policy `admin_all` trên conversations, không cần RPC mới.
 */
export async function ensureOrderConversation(
  contact: OrderChatContact,
): Promise<OrderConversation> {
  const existing = await findOrderConversation(contact)
  if (existing) return existing
  const insert: Database['public']['Tables']['conversations']['Insert'] =
    contact.kind === 'customer'
      ? { customer_id: contact.customerId }
      : { guest_token: contact.guestToken }
  const { data, error } = await supabase.from('conversations').insert(insert).select('*')
  if (error) {
    if (/duplicate key|23505/i.test(error.message)) {
      const again = await findOrderConversation(contact)
      if (again) return again
    }
    throw new Error(error.message)
  }
  const created = (data ?? [])[0] as OrderConversation | undefined
  if (!created) throw new Error('Không tạo được hội thoại.')
  return created
}

// ---- RPC theo spec §3.2 ----
export async function adminApproveRequest(orderId: number): Promise<void> {
  const { error } = await supabase.rpc('admin_approve_request', { p_order_id: orderId })
  if (error) throw new Error(error.message)
}

export async function adminRejectRequest(orderId: number, reason: string): Promise<void> {
  const { error } = await supabase.rpc('admin_reject_request', {
    p_order_id: orderId,
    p_reason: reason,
  })
  if (error) throw new Error(error.message)
}

export async function adminAddEta(orderId: number, minutes: number): Promise<void> {
  const { error } = await supabase.rpc('admin_add_eta', { p_order_id: orderId, p_minutes: minutes })
  if (error) throw new Error(error.message)
}

export async function adminMarkReady(orderId: number): Promise<void> {
  const { error } = await supabase.rpc('admin_mark_ready', { p_order_id: orderId })
  if (error) throw new Error(error.message)
}

export async function adminCompleteOrder(orderId: number, paid: boolean): Promise<void> {
  const { error } = await supabase.rpc('admin_complete_order', {
    p_order_id: orderId,
    p_paid: paid,
  })
  if (error) throw new Error(error.message)
}

export async function adminCancelOrder(orderId: number, reason: string): Promise<void> {
  const { error } = await supabase.rpc('admin_cancel_order', {
    p_order_id: orderId,
    p_reason: reason,
  })
  if (error) throw new Error(error.message)
}

export async function adminProposeAdjustment(
  orderId: number,
  deliveryFee: number,
  adjustmentAmount: number,
  note: string,
): Promise<void> {
  const { error } = await supabase.rpc('admin_propose_adjustment', {
    p_order_id: orderId,
    p_delivery_fee: deliveryFee,
    p_adjustment_amount: adjustmentAmount,
    p_note: note,
  })
  if (error) throw new Error(error.message)
}

export async function adminMarkMessengerHandoff(orderId: number): Promise<void> {
  const { error } = await supabase.rpc('admin_mark_messenger_handoff', { p_order_id: orderId })
  if (error) throw new Error(error.message)
}

/** Quán chấp nhận hoặc từ chối yêu cầu huỷ của khách (FR-25, BR-23). */
export async function adminResolveCancelRequest(
  orderId: number,
  accept: boolean,
  note?: string,
): Promise<void> {
  const { error } = await supabase.rpc('admin_resolve_cancel_request', {
    p_order_id: orderId,
    p_accept: accept,
    p_note: note ?? undefined,
  })
  if (error) throw new Error(error.message)
}

/** Tạm ngưng nhận đơn (có hoặc không hạn) hoặc mở lại ngay (FR-28, BR-34). */
export async function adminSetAcceptingOrders(
  accepting: boolean,
  until?: string | null,
): Promise<void> {
  const { error } = await supabase.rpc('admin_set_accepting_orders', {
    p_accepting: accepting,
    p_until: until ?? undefined,
  })
  if (error) throw new Error(error.message)
}

/** Quán xác nhận đã nhận tiền (FR-29, BR-39). Không tự hoàn tất đơn. */
export async function adminConfirmPayment(orderId: number): Promise<void> {
  const { error } = await supabase.rpc('admin_confirm_payment', { p_order_id: orderId })
  if (error) throw new Error(error.message)
}

/** Quán đánh dấu đã hoàn tiền ngoài hệ thống (FR-29, BR-39, BR-40). */
export async function adminMarkRefunded(orderId: number): Promise<void> {
  const { error } = await supabase.rpc('admin_mark_refunded', { p_order_id: orderId })
  if (error) throw new Error(error.message)
}

/**
 * FR-51: đánh dấu đơn đã in hoá đơn (giữ mốc in đầu tiên, không cấm in lại).
 * Trả về thời điểm in lần đầu.
 */
export async function adminMarkOrderPrinted(orderId: number): Promise<string> {
  const { data, error } = await supabase.rpc('admin_mark_order_printed', {
    p_order_id: orderId,
  })
  if (error) throw new Error(error.message)
  return data
}

/** Quán đổi trạng thái xác minh của khách (FR-32, BR-47). */
export async function adminSetCustomerStatus(
  customerId: number,
  status: 'unverified' | 'verified' | 'disputed',
  note?: string,
): Promise<void> {
  const { error } = await supabase.rpc('admin_set_customer_status', {
    p_customer_id: customerId,
    p_status: status,
    p_note: note ?? undefined,
  })
  if (error) throw new Error(error.message)
}

/** Quán trả lời chat, tuỳ chọn tham chiếu đơn/món (FR-33, BR-55). */
export async function adminReply(
  conversationId: number,
  body: string,
  options: { isGoodExample?: boolean; orderId?: number; productId?: number } = {},
): Promise<void> {
  const { error } = await supabase.rpc('admin_reply', {
    p_conversation_id: conversationId,
    p_body: body,
    p_is_good_example: options.isGoodExample ?? false,
    p_order_id: options.orderId ?? undefined,
    p_product_id: options.productId ?? undefined,
  })
  if (error) throw new Error(error.message)
}

/** Quán đánh dấu đã đọc hội thoại (BR-55). */
export async function adminMarkConversationRead(conversationId: number): Promise<void> {
  const { error } = await supabase.rpc('admin_mark_conversation_read', {
    p_conversation_id: conversationId,
  })
  if (error) throw new Error(error.message)
}

export async function adminSetInternalNote(orderId: number, note: string): Promise<void> {
  const { error } = await supabase
    .from('orders')
    .update({ internal_note: note.trim() || null })
    .eq('id', orderId)
  if (error) throw error
  // Ghi sự kiện
  await supabase.from('order_events').insert({
    order_id: orderId,
    event: 'internal_note_updated',
    actor: 'admin',
    data: { note: note.trim() || null },
  })
}

export async function adminSetNeedsAttention(
  orderId: number,
  needs: boolean,
  reason: string | null,
): Promise<void> {
  const { error } = await supabase
    .from('orders')
    .update({ needs_attention: needs, attention_reason: needs ? (reason?.trim() || null) : null })
    .eq('id', orderId)
  if (error) throw error
  await supabase.from('order_events').insert({
    order_id: orderId,
    event: needs ? 'attention_flagged' : 'attention_cleared',
    actor: 'admin',
    data: { reason: needs ? (reason?.trim() || null) : null },
  })
}
export const STATUS_LABELS: Record<OrderStatus, string> = {
  request: 'Chờ duyệt',
  new: 'Đã nhận',
  completed: 'Hoàn tất',
  cancelled: 'Đã huỷ',
}

export const TYPE_LABELS: Record<OrderType, string> = {
  pickup_now: 'Lấy ngay',
  pickup_scheduled: 'Hẹn giờ',
  delivery: 'Giao đi',
  dine_in: 'Tại quán',
}

export const REQUEST_REASON_LABELS: Record<string, string> = {
  needs_review: 'Cần quán duyệt',
  has_note: 'Có ghi chú',
  unverified_customer: 'Khách chưa xác minh',
  too_far: 'Xa quá bán kính miễn phí',
  below_min: 'Dưới giá trị miễn phí',
  hard_route: 'Đường khó',
  price_change: 'Đổi giá',
  other: 'Khác',
  // Mã cũ còn trong đơn lịch sử (trước migration 20261207).
  set_note: 'Đổi món / ghi chú',
}
