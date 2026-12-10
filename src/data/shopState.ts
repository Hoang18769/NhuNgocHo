import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'
import { readBoolSetting } from '@/features/admin/reminders'

export type ClosedDate = Database['public']['Tables']['closed_dates']['Row']

/** Trạng thái nhận đơn đọc từ `shop_settings` (BR-34). */
export type AcceptingState = {
  accepting: boolean
  /** ISO hoặc null = tạm ngưng đến khi mở lại bằng tay. */
  pausedUntil: string | null
}

export async function fetchAcceptingState(): Promise<AcceptingState> {
  const { data, error } = await supabase
    .from('shop_settings')
    .select('key, value')
    .in('key', ['accepting_orders', 'paused_until'])
  if (error) throw new Error(error.message)

  const byKey = new Map((data ?? []).map((row) => [row.key, row.value]))
  const accepting = byKey.get('accepting_orders')
  const paused = byKey.get('paused_until')

  return {
    accepting: readBoolSetting(accepting, true),
    pausedUntil: typeof paused === 'string' ? paused : null,
  }
}

/**
 * FR-28/BR-34: tạm ngưng hoặc mở lại. `until = null` nghĩa là mở lại bằng tay.
 * D-29: không lưu lý do cho khách.
 */
export async function setAccepting(accepting: boolean, until?: string | null): Promise<void> {
  const { error } = await supabase.rpc('admin_set_accepting_orders', {
    p_accepting: accepting,
    p_until: until ?? undefined,
  })
  if (error) throw new Error(error.message)
}

export async function fetchClosedDates(): Promise<ClosedDate[]> {
  const { data, error } = await supabase
    .from('closed_dates')
    .select('*')
    .order('day', { ascending: true })
  if (error) throw new Error(error.message)
  return data ?? []
}

/** BR-35: thêm ngày nghỉ ngoại lệ, ghi đè lịch tuần. */
export async function addClosedDate(day: string, label: string | null): Promise<void> {
  const { error } = await supabase
    .from('closed_dates')
    // `kind` bị ràng buộc check: closed_all_day | closed_morning | closed_evening.
    .insert({ day, label, kind: 'closed_all_day' })
  if (error) throw new Error(error.message)
}

export async function removeClosedDate(day: string): Promise<void> {
  const { error } = await supabase.from('closed_dates').delete().eq('day', day)
  if (error) throw new Error(error.message)
}

/** Kiểm tra một ngày có bị đóng không, dùng để báo trước khi lưu. */
export function isDayClosed(dates: ClosedDate[], day: string): boolean {
  return dates.some((row) => row.day === day)
}

/**
 * Ngày "hôm nay" theo giờ quán (Asia/Ho_Chi_Minh), dạng `YYYY-MM-DD`.
 *
 * `closed_dates.day` được so với ngày của quán, không phải UTC. Lệch múi giờ làm
 * chọn nhầm ngày: lúc 23:30 giờ Việt Nam thì UTC vẫn là hôm trước, nên ngày nghỉ
 * ghi vào hôm qua và quán vẫn mở. Đã gặp đúng lỗi này khi kiểm thử.
 */
export function todayInShopTimeZone(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}
