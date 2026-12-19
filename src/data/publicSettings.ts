import { supabase } from '@/lib/supabase'
import type { Json } from '@/types/database'
import { readBoolSetting } from '@/features/admin/reminders'
import { cachedFetch } from './cache'

/** Cấu hình công khai quán cho khách (`v_public_settings`, spec C-01/C-04).
 *  Chỉ các khoá an toàn đã được view lọc sẵn; `shop_settings` vẫn riêng tư. */
export type PublicSettings = {
  acceptingOrders: boolean
  pausedUntil: string | null
  waitDefaultMin: number
  /** Ảnh QR MoMo quán tự tải lên ở A-08; null = quán chưa đặt. */
  paymentQrUrl: string | null
  /** Mẫu lời nhắn chuyển khoản, có chỗ trống `{code}` và `{total}`. */
  paymentMessageTemplate: string | null
}

const DEFAULTS: PublicSettings = {
  acceptingOrders: true,
  pausedUntil: null,
  waitDefaultMin: 20,
  paymentQrUrl: null,
  paymentMessageTemplate: null,
}

function asNumber(value: Json | undefined): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

/** Đọc cấu hình công khai. Lỗi mạng thì dùng mặc định để giỏ vẫn dùng được;
 *  đây chỉ là con số hiển thị, giá trị thật do server tính khi tạo đơn (R-01). */
export async function fetchPublicSettings(): Promise<PublicSettings> {
  return cachedFetch('settings:public', loadPublicSettings, {
    tables: ['shop_settings'],
    ttlMs: 5 * 60_000,
    persist: true,
  })
}

async function loadPublicSettings(): Promise<PublicSettings> {
  const { data, error } = await supabase
    .from('v_public_settings')
    .select('key, value')
  if (error) throw new Error(error.message)

  const map = new Map<string, Json>()
  for (const row of data ?? []) map.set(row.key, row.value)

  const wait = asNumber(map.get('wait_default_min'))
  const accepting = map.get('accepting_orders')
  const paused = map.get('paused_until')
  const qr = map.get('payment_qr_image_url')
  const template = map.get('payment_message_template')

  return {
    acceptingOrders: readBoolSetting(accepting, DEFAULTS.acceptingOrders),
    pausedUntil: typeof paused === 'string' ? paused : null,
    waitDefaultMin: wait ?? DEFAULTS.waitDefaultMin,
    // Chuỗi rỗng cũng coi như chưa đặt, để khách không thấy ô ảnh trống.
    paymentQrUrl: typeof qr === 'string' && qr.trim() ? qr : null,
    paymentMessageTemplate: typeof template === 'string' && template.trim() ? template : null,
  }
}

/**
 * Điền lời nhắn chuyển khoản từ mẫu của quán.
 *
 * Mẫu mặc định ở DB là `Đơn {code} - {total}đ`. Chỗ trống lạ giữ nguyên để quán
 * thấy được là mẫu sai, thay vì im lặng bỏ mất chữ.
 */
export function fillPaymentMessage(
  template: string | null,
  values: { code: string; total: number },
): string {
  const pattern = template?.trim() || 'Đơn {code} - {total}đ'
  return pattern
    .replaceAll('{code}', values.code)
    .replaceAll('{total}', new Intl.NumberFormat('vi-VN').format(values.total))
}

/** Ảnh QR chỉ có nghĩa khi quán đã tải lên. */
export function paymentQrIsReady(settings: PublicSettings): boolean {
  return settings.paymentQrUrl !== null
}
