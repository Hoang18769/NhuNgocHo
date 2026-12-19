import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'
import type { OrderStatus, OrderType } from './orders'

/**
 * FR-31/FR-32: dữ liệu cho màn Khách (A-09).
 *
 * Admin đọc được mọi bảng nhờ policy `admin_all`, nên chi tiết khách đọc thẳng
 * bảng gốc; đổi trạng thái xác minh đi qua RPC `admin_set_customer_status`
 * (R-21) để có `verified_at` và ghi chú nội bộ đi cùng.
 */

export type CustomerSummary = Database['public']['Views']['v_customer_summary']['Row']
export type CustomerProfile = Database['public']['Tables']['customers']['Row']
export type CustomerAddress = Database['public']['Tables']['customer_addresses']['Row']
export type AccountStatus = Database['public']['Enums']['account_status']

export type CustomerOrderSummary = {
  id: number
  code: string
  status: OrderStatus
  type: OrderType
  total: number
  createdAt: string
}

export type CustomerDetail = {
  profile: CustomerProfile
  addresses: CustomerAddress[]
  orders: CustomerOrderSummary[]
  conversationId: number | null
}

/** Danh sách khách cho A-09 (tìm theo tên hoặc SĐT). */
export async function fetchCustomers(search: string): Promise<CustomerSummary[]> {
  let request = supabase
    .from('v_customer_summary')
    .select('*')
    .order('last_order_at', { ascending: false, nullsFirst: false })
  const needle = search.trim()
  if (needle) {
    const safe = needle.replace(/[%,()]/g, ' ')
    request = request.or(`display_name.ilike.%${safe}%,phone.ilike.%${safe}%`)
  }
  const { data, error } = await request.limit(300)
  if (error) throw new Error(error.message)
  return data ?? []
}

/** Hồ sơ, sổ địa chỉ, đơn gần đây và hội thoại của một khách. */
export async function fetchCustomerDetail(customerId: number): Promise<CustomerDetail> {
  const [profileResult, addressResult, orderResult, conversationResult] = await Promise.all([
    supabase.from('customers').select('*').eq('id', customerId).maybeSingle(),
    supabase
      .from('customer_addresses')
      .select('*')
      .eq('customer_id', customerId)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: true }),
    supabase
      .from('orders')
      .select('id, code, status, type, total, created_at')
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false })
      .limit(20),
    supabase
      .from('conversations')
      .select('id')
      .eq('customer_id', customerId)
      .order('last_message_at', { ascending: false })
      .limit(1),
  ])

  if (profileResult.error) throw new Error(profileResult.error.message)
  if (addressResult.error) throw new Error(addressResult.error.message)
  if (orderResult.error) throw new Error(orderResult.error.message)
  if (conversationResult.error) throw new Error(conversationResult.error.message)
  if (!profileResult.data) throw new Error('NOT_FOUND')

  return {
    profile: profileResult.data,
    addresses: addressResult.data ?? [],
    orders: (orderResult.data ?? []).map((row) => ({
      id: row.id,
      code: row.code,
      status: row.status,
      type: row.type,
      total: Number(row.total ?? 0),
      createdAt: row.created_at,
    })),
    conversationId: conversationResult.data?.[0]?.id ?? null,
  }
}

/**
 * FR-32/BR-47: đổi trạng thái xác minh, kèm ghi chú nội bộ nếu có.
 *
 * RPC giữ nguyên ghi chú cũ khi `note` để trống (coalesce), nên đổi trạng thái
 * không xoá mất ghi chú đã ghi trước đó.
 */
export async function setCustomerStatus(
  customerId: number,
  status: AccountStatus,
  note?: string,
): Promise<void> {
  const { error } = await supabase.rpc('admin_set_customer_status', {
    p_customer_id: customerId,
    p_status: status,
    p_note: note?.trim() ? note.trim() : undefined,
  })
  if (error) throw new Error(error.message)
}
