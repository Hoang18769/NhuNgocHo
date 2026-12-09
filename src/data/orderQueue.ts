import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'

export type PrepRow = Database['public']['Views']['v_prep_board']['Row']
export type OrderStatus = Database['public']['Enums']['order_status']
export type OrderType = Database['public']['Enums']['order_type']

/** Một topping con trong `v_prep_board.toppings`. */
export type PrepTopping = {
  id: number
  name: string
  quantity: number
  note: string | null
  is_made: boolean
}

/** `jsonb` từ PostgREST về dạng mảng object; lọc bỏ giá trị lạ. */
export function parsePrepToppings(value: unknown): PrepTopping[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((entry) => {
    if (typeof entry !== 'object' || entry === null) return []
    const row = entry as Record<string, unknown>
    const id = Number(row.id)
    const quantity = Number(row.quantity)
    if (!Number.isFinite(id) || !Number.isFinite(quantity)) return []
    return [{
      id,
      name: typeof row.name === 'string' ? row.name : '',
      quantity,
      note: typeof row.note === 'string' ? row.note : null,
      is_made: row.is_made === true,
    }]
  })
}

/**
 * FR-26: danh sách món cần chuẩn bị. Chỉ đơn `new`, chỉ dòng chưa làm, không gộp
 * món giống nhau. View đã sắp theo tên món nên món giống nằm gần nhau.
 */
export async function fetchPrepBoard(): Promise<PrepRow[]> {
  const { data, error } = await supabase
    .from('v_prep_board')
    .select('*')
    .limit(300)
  if (error) throw new Error(error.message)
  return data ?? []
}

/** FR-26/AC-13: đánh dấu đã làm một dòng món; không đổi trạng thái đơn. */
export async function setItemMade(itemId: number, made: boolean): Promise<void> {
  const { error } = await supabase.rpc('admin_set_item_made', {
    p_item_id: itemId,
    p_made: made,
  })
  if (error) throw new Error(error.message)
}

// ---- Lọc và sắp hàng đợi (FR-22) ----

export type QueueFilter = {
  search: string
  status: OrderStatus | 'all'
  type: OrderType | 'all'
  /** Chỉ đơn khách đã báo chuyển khoản (BR-39). */
  paymentClaimedOnly: boolean
}

export type QueueSort = 'created' | 'ready' | 'deadline' | 'urgency'

export const DEFAULT_FILTER: QueueFilter = {
  search: '',
  status: 'all',
  type: 'all',
  paymentClaimedOnly: false,
}

/** Bỏ dấu tiếng Việt để tìm "com ga" vẫn ra "Cơm gà". */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

type SearchableOrder = {
  code: string
  contact_name: string | null
  contact_phone: string | null
}

/** FR-22: tìm theo mã đơn, tên khách, SĐT. */
export function matchesSearch(order: SearchableOrder, search: string): boolean {
  const needle = normalize(search)
  if (!needle) return true
  const haystack = normalize(`${order.code} ${order.contact_name ?? ''} ${order.contact_phone ?? ''}`)
  return haystack.includes(needle)
}

type FilterableOrder = SearchableOrder & {
  status: OrderStatus
  type: OrderType
  payment_status: string
}

export function matchesFilter(order: FilterableOrder, filter: QueueFilter): boolean {
  if (filter.status !== 'all' && order.status !== filter.status) return false
  if (filter.type !== 'all' && order.type !== filter.type) return false
  if (filter.paymentClaimedOnly && order.payment_status !== 'claimed') return false
  return matchesSearch(order, filter.search)
}

type SortableOrder = {
  status: OrderStatus
  created_at: string
  scheduled_for: string | null
  estimated_ready_at: string | null
  request_expires_at: string | null
  payment_status: string
}

function timeValue(value: string | null): number {
  return value ? new Date(value).getTime() : Number.MAX_SAFE_INTEGER
}

/** Giờ nhận: đơn hẹn giờ dùng `scheduled_for`, còn lại dùng giờ sẵn sàng dự kiến. */
function readyValue(order: SortableOrder): number {
  return timeValue(order.scheduled_for ?? order.estimated_ready_at)
}

/**
 * FR-22: sắp xếp. Mặc định `urgency` — đơn `new` trước `request` (luật cứng của
 * FR-22), trong mỗi nhóm thì hạn gần nhất lên đầu.
 */
export function sortOrders<T extends SortableOrder>(orders: T[], sort: QueueSort): T[] {
  const copy = [...orders]
  if (sort === 'urgency') {
    return copy.sort((a, b) => {
      const rank = rankStatus(a)
      if (rank !== rankStatus(b)) return rank - rankStatus(b)
      const claimDelta = rankClaim(a) - rankClaim(b)
      if (claimDelta !== 0) return claimDelta
      return timeValue(a.request_expires_at) - timeValue(b.request_expires_at)
    })
  }
  if (sort === 'created') {
    return copy.sort((a, b) => timeValue(a.created_at) - timeValue(b.created_at))
  }
  if (sort === 'ready') {
    return copy.sort((a, b) => readyValue(a) - readyValue(b))
  }
  return copy.sort((a, b) => timeValue(a.request_expires_at) - timeValue(b.request_expires_at))
}

/** FR-22: `new` đứng trước `request`; đơn đã xong/huỷ xuống cuối. */
function rankStatus(order: SortableOrder): number {
  if (order.status === 'new') return 0
  if (order.status === 'request') return 1
  return 2
}

/** Khách đã báo chuyển khoản thì đáng chú ý hơn. */
function rankClaim(order: SortableOrder): number {
  return order.payment_status === 'claimed' ? 0 : 1
}

/**
 * Danh sách chuẩn bị luôn đứng trước, không trộn vào hàng đợi: bếp cần một chỗ
 * riêng (FR-26). Hàm tách giữ nguyên thứ tự đã sắp.
 */
export function splitPrep<T extends { status: OrderStatus }>(
  orders: T[],
): { readyToPrepare: T[]; rest: T[] } {
  const readyToPrepare: T[] = []
  const rest: T[] = []
  for (const order of orders) {
    if (order.status === 'new') readyToPrepare.push(order)
    else rest.push(order)
  }
  return { readyToPrepare, rest }
}
