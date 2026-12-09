import { supabase } from '@/lib/supabase'

export type ResetPinResult = { pin: string }

/**
 * FR-32/BR-48: quán đặt lại PIN cho khách.
 *
 * PIN là password của Supabase Auth nên phải qua Edge Function `admin-reset-pin`
 * (cần service_role ở server, không bao giờ ở client). Hàm trả PIN **một lần**;
 * gọi lại thì PIN cũ mất hiệu lực.
 */
export async function adminResetPin(customerId: number): Promise<ResetPinResult> {
  const { data, error } = await supabase.functions.invoke('admin-reset-pin', {
    body: { customer_id: customerId },
  })

  if (error) {
    // FunctionsHttpError mang body lỗi trong `context`; đọc để hiện đúng mã.
    const context = (error as { context?: { body?: unknown } }).context
    const body = context?.body
    if (body && typeof body === 'object' && 'error' in body) {
      throw new Error(String((body as { error: unknown }).error))
    }
    throw new Error(error.message)
  }

  const pin = (data as { pin?: unknown } | null)?.pin
  if (typeof pin !== 'string' || !/^\d{6}$/.test(pin)) {
    throw new Error('Máy chủ không trả PIN hợp lệ.')
  }
  return { pin }
}
