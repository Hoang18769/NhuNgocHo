import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'
import { getCurrentCustomer } from './customerAuth'
import type { Customer } from './customerAuth'
import { bumpTable } from './cache'

export type CustomerAddress = Database['public']['Tables']['customer_addresses']['Row']

export type AddressInput = {
  label: string | null
  recipient_name: string
  recipient_phone: string
  address: string
}

/** BR-51: khách chỉ sửa được tên hiển thị. */
export async function updateDisplayName(customerId: number, name: string): Promise<void> {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('NAME_REQUIRED')

  const { error } = await supabase
    .from('customers')
    .update({ display_name: trimmed })
    .eq('id', customerId)
  if (error) throw new Error(error.message)
  bumpTable('customers')
}

export async function fetchAddresses(): Promise<CustomerAddress[]> {
  const { data, error } = await supabase
    .from('customer_addresses')
    .select('*')
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: true })
  if (error) throw new Error(error.message)
  return data ?? []
}

async function currentCustomerId(): Promise<number> {
  const customer: Customer | null = await getCurrentCustomer()
  if (!customer) throw new Error('LOGIN_REQUIRED')
  return customer.id
}

/**
 * Thêm địa chỉ. Địa chỉ đầu tiên tự thành mặc định (BR-50: mỗi khách có một bộ
 * nhận hàng mặc định). Đặt mặc định ở đây vì khách vừa nhập xong là dùng ngay.
 */
export async function addAddress(input: AddressInput): Promise<void> {
  const customerId = await currentCustomerId()
  const existing = await fetchAddresses()

  const { error } = await supabase.from('customer_addresses').insert({
    customer_id: customerId,
    label: input.label,
    recipient_name: input.recipient_name,
    recipient_phone: input.recipient_phone,
    address: input.address,
    is_default: existing.length === 0,
  })
  if (error) throw new Error(error.message)
}

/**
 * Sửa địa chỉ có sẵn (FR-19). RLS `own_all` cho khách ghi địa chỉ của mình nên
 * không cần RPC; vẫn lọc theo `customer_id` để không sửa được của người khác.
 * Không đổi `is_default`: địa chỉ đang mặc định vẫn mặc định sau khi sửa.
 */
export async function updateAddress(addressId: number, input: AddressInput): Promise<void> {
  const customerId = await currentCustomerId()

  const { data, error } = await supabase
    .from('customer_addresses')
    .update({
      label: input.label,
      recipient_name: input.recipient_name,
      recipient_phone: input.recipient_phone,
      address: input.address,
    })
    .eq('id', addressId)
    .eq('customer_id', customerId)
    .select('id')
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error('NOT_FOUND')
}

/**
 * Đặt một địa chỉ làm mặc định. Bỏ mặc định ở địa chỉ cũ trước, nếu không sẽ có
 * hai dòng cùng mặc định và màn đặt hàng không biết chọn cái nào.
 */
export async function setDefaultAddress(addressId: number): Promise<void> {
  const customerId = await currentCustomerId()

  const { error: clearError } = await supabase
    .from('customer_addresses')
    .update({ is_default: false })
    .eq('customer_id', customerId)
    .eq('is_default', true)
  if (clearError) throw new Error(clearError.message)

  const { error } = await supabase
    .from('customer_addresses')
    .update({ is_default: true })
    .eq('id', addressId)
    .eq('customer_id', customerId)
  if (error) throw new Error(error.message)
}

export async function removeAddress(addressId: number): Promise<void> {
  const customerId = await currentCustomerId()

  const { data: target, error: readError } = await supabase
    .from('customer_addresses')
    .select('id, is_default')
    .eq('id', addressId)
    .eq('customer_id', customerId)
    .maybeSingle()
  if (readError) throw new Error(readError.message)
  if (!target) throw new Error('NOT_FOUND')

  const { error } = await supabase
    .from('customer_addresses')
    .delete()
    .eq('id', addressId)
    .eq('customer_id', customerId)
  if (error) throw new Error(error.message)

  // Xoá địa chỉ mặc định thì đôn địa chỉ còn lại lên, để khách vẫn có mặc định.
  if (target.is_default) {
    const remaining = await fetchAddresses()
    const next = remaining[0]
    if (next) await setDefaultAddress(next.id)
  }
}

/** Chữ cái đầu của tên, dùng cho ảnh đại diện chữ. */
export function initialsOf(name: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  const first = words[0]?.[0] ?? ''
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : ''
  return `${first}${last}`.toUpperCase()
}
