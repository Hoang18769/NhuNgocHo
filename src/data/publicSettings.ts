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
  /** Vị trí quán để tính khoảng cách giao; null = chưa cấu hình. */
  shopLat: number | null
  shopLng: number | null
  /** Khoảng cách giao tối đa (BR-17). */
  deliveryMaxKm: number
  /** Bán kính miễn phí giao (BR-16). */
  deliveryFreeRadiusKm: number
  /** Giá trị đơn tối thiểu để được miễn phí giao (BR-16). */
  deliveryFreeMinOrder: number
  /** Đặt đơn hẹn giờ trước ít nhất bao nhiêu phút (BR-31). */
  pickupMinLeadMin: number
  /** Đặt đơn hẹn giờ trước tối đa bao nhiêu giờ (BR-31). */
  pickupMaxAdvanceHours: number
}

const DEFAULTS: PublicSettings = {
  acceptingOrders: true,
  pausedUntil: null,
  waitDefaultMin: 20,
  paymentQrUrl: null,
  paymentMessageTemplate: null,
  shopLat: null,
  shopLng: null,
  deliveryMaxKm: 5,
  deliveryFreeRadiusKm: 2,
  deliveryFreeMinOrder: 50000,
  pickupMinLeadMin: 60,
  pickupMaxAdvanceHours: 24,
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
  const shopLat = asNumber(map.get('shop_lat'))
  const shopLng = asNumber(map.get('shop_lng'))
  const deliveryMaxKm = asNumber(map.get('delivery_max_km'))
  const deliveryFreeRadiusKm = asNumber(map.get('delivery_free_radius_km'))
  const deliveryFreeMinOrder = asNumber(map.get('delivery_free_min_order'))
  const pickupMinLeadMin = asNumber(map.get('pickup_min_lead_min'))
  const pickupMaxAdvanceHours = asNumber(map.get('pickup_max_advance_hours'))

  return {
    acceptingOrders: readBoolSetting(accepting, DEFAULTS.acceptingOrders),
    pausedUntil: typeof paused === 'string' ? paused : null,
    waitDefaultMin: wait ?? DEFAULTS.waitDefaultMin,
    // Chuỗi rỗng cũng coi như chưa đặt, để khách không thấy ô ảnh trống.
    paymentQrUrl: typeof qr === 'string' && qr.trim() ? qr : null,
    paymentMessageTemplate: typeof template === 'string' && template.trim() ? template : null,
    shopLat,
    shopLng,
    deliveryMaxKm: deliveryMaxKm ?? DEFAULTS.deliveryMaxKm,
    deliveryFreeRadiusKm: deliveryFreeRadiusKm ?? DEFAULTS.deliveryFreeRadiusKm,
    deliveryFreeMinOrder: deliveryFreeMinOrder ?? DEFAULTS.deliveryFreeMinOrder,
    pickupMinLeadMin: pickupMinLeadMin ?? DEFAULTS.pickupMinLeadMin,
    pickupMaxAdvanceHours: pickupMaxAdvanceHours ?? DEFAULTS.pickupMaxAdvanceHours,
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
