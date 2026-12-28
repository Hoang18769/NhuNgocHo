import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'
import { bumpTable, cachedFetch, clearPersonalCache } from './cache'

export type Customer = Database['public']['Tables']['customers']['Row']

/**
 * Sự kiện nội bộ báo hồ sơ khách vừa đổi (đổi PIN xong, …). Layout khách nghe để
 * tải lại `must_change_pin` trước khi mở khoá các màn khác.
 */
export const CUSTOMER_UPDATED_EVENT = 'nhungocho:customer-updated'

export function emitCustomerUpdated(mustChangePin?: boolean): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent<{ mustChangePin?: boolean }>(CUSTOMER_UPDATED_EVENT, {
      detail: mustChangePin === undefined ? {} : { mustChangePin },
    }),
  )
}

/** Email nội bộ dẫn xuất từ SĐT. Khách không bao giờ thấy giá trị này. */
export function emailForPhone(phone: string): string {
  const normalized = normalizePhone(phone) ?? phone.replace(/[\s.\-()]/g, '')
  return `p${normalized}@khach.nhungocho.local`
}

export function normalizePhone(raw: string): string | null {
  let digits = raw.replace(/[\s.\-()]/g, '')
  // Chấp nhận cả đầu số +84 / 84 và chuyển về dạng 0xxxxxxxxx.
  if (digits.startsWith('+84')) digits = '0' + digits.slice(3)
  else if (digits.startsWith('84') && digits.length === 11) digits = '0' + digits.slice(2)
  return /^0\d{9}$/.test(digits) ? digits : null
}

/** Hồ sơ khách đang đăng nhập, hoặc null nếu chưa đăng nhập. */
export async function getCurrentCustomer(): Promise<Customer | null> {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(error.message)
  const user = data.session?.user
  if (!user) return null

  // Hồ sơ ít đổi: nhiều màn (C-09/C-10/C-11/C-12) cùng đọc, chỉ một lần gọi.
  return cachedFetch(
    `customer:${user.id}`,
    async () => {
      const { data: row, error: rowError } = await supabase
        .from('customers')
        .select('*')
        .eq('auth_user_id', user.id)
        .maybeSingle()
      if (rowError) throw new Error(rowError.message)
      return row
    },
    {
      tables: ['customers'],
      ttlMs: 5 * 60_000,
      shouldCache: (row) => row !== null,
    },
  )
}

/** BR-46: đăng nhập bằng SĐT + PIN. SĐT được đổi thành email nội bộ.
 *  AC-17: đi qua Edge Function `customer-login` để kiểm khoá PIN (5 lần → 15 phút). */
export async function signInCustomer(phone: string, pin: string): Promise<void> {
  const normalized = normalizePhone(phone)
  if (!normalized) throw new Error('PHONE_INVALID')

  const { data, error } = await supabase.functions.invoke('customer-login', {
    body: { phone: normalized, pin },
  })

  if (error) {
    const context = (error as { context?: { body?: unknown } }).context
    const body = context?.body
    if (body && typeof body === 'object' && 'error' in body) {
      throw new Error(String((body as { error: unknown }).error))
    }
    // Edge Function chưa deploy hoặc lỗi mạng: thử đăng nhập trực tiếp (không có khoá).
    const { error: directError } = await supabase.auth.signInWithPassword({
      email: emailForPhone(normalized),
      password: pin,
    })
    if (directError) throw new Error('LOGIN_FAILED')
    clearPersonalCache()
    return
  }

  const result = data as { access_token?: string; refresh_token?: string } | null
  if (result?.access_token && result?.refresh_token) {
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: result.access_token,
      refresh_token: result.refresh_token,
    })
    if (sessionError) throw new Error('LOGIN_FAILED')
  } else {
    throw new Error('LOGIN_FAILED')
  }
  // Hồ sơ phải được đọc mới sau đăng nhập (must_change_pin có thể vừa đổi).
  clearPersonalCache()
}

/**
 * BR-49: đăng ký bằng SĐT + PIN. Phải qua Edge Function vì tạo tài khoản cần
 * `service_role`, khoá này không bao giờ được ở client.
 */
export async function registerCustomer(name: string, phone: string, pin: string): Promise<void> {
  const normalized = normalizePhone(phone)
  if (!normalized) throw new Error('PHONE_INVALID')

  const { data, error } = await supabase.functions.invoke('customer-register', {
    body: { name, phone: normalized, pin },
  })

  if (error) {
    const context = (error as { context?: { body?: unknown } }).context
    const body = context?.body
    if (body && typeof body === 'object' && 'error' in body) {
      throw new Error(String((body as { error: unknown }).error))
    }
    throw new Error('REGISTER_FAILED')
  }
  if ((data as { created?: boolean } | null)?.created !== true) {
    throw new Error('REGISTER_FAILED')
  }

  // Đăng ký xong đăng nhập luôn để khách vào được ngay.
  await signInCustomer(normalized, pin)
}

/** FR-18: khách tự đổi PIN. */
export async function changeCustomerPin(currentPin: string, newPin: string): Promise<void> {
  const { data, error } = await supabase.functions.invoke('customer-change-pin', {
    body: { current_pin: currentPin, new_pin: newPin },
  })
  if (error) {
    const context = (error as { context?: { body?: unknown } }).context
    const body = context?.body
    if (body && typeof body === 'object' && 'error' in body) {
      throw new Error(String((body as { error: unknown }).error))
    }
    throw new Error('PIN_CHANGE_FAILED')
  }
  if ((data as { changed?: boolean } | null)?.changed !== true) {
    throw new Error('PIN_CHANGE_FAILED')
  }
  bumpTable('customers')
  // Edge Function đã tắt must_change_pin; báo layout khách mở khoá ngay.
  emitCustomerUpdated(false)
}

export async function signOutCustomer(): Promise<void> {
  const { cleanupCustomerPush } = await import('./push')
  await cleanupCustomerPush()
  const { error } = await supabase.auth.signOut()
  if (error) throw new Error(error.message)
  clearPersonalCache()
}
