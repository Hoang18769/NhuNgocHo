import { supabase } from '@/lib/supabase'
import type { Json } from '@/types/database'

/** Cấu hình công khai quán cho khách (`v_public_settings`, spec C-01/C-04).
 *  Chỉ các khoá an toàn đã được view lọc sẵn; `shop_settings` vẫn riêng tư. */
export type PublicSettings = {
  acceptingOrders: boolean
  pausedUntil: string | null
  waitDefaultMin: number
}

const DEFAULTS: PublicSettings = {
  acceptingOrders: true,
  pausedUntil: null,
  waitDefaultMin: 20,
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
  const { data, error } = await supabase
    .from('v_public_settings')
    .select('key, value')
  if (error) throw new Error(error.message)

  const map = new Map<string, Json>()
  for (const row of data ?? []) map.set(row.key, row.value)

  const wait = asNumber(map.get('wait_default_min'))
  const accepting = map.get('accepting_orders')
  const paused = map.get('paused_until')

  return {
    acceptingOrders: typeof accepting === 'boolean' ? accepting : DEFAULTS.acceptingOrders,
    pausedUntil: typeof paused === 'string' ? paused : null,
    waitDefaultMin: wait ?? DEFAULTS.waitDefaultMin,
  }
}
