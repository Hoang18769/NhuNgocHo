/** Chu kỳ nhắc quán (BR-22, FR-45): 10 phút. */
export const REMIND_EVERY_MS = 10 * 60 * 1000

type RemindableOrder = {
  status: string
  awaiting_customer: boolean
  request_expires_at: string | null
}

/**
 * FR-45/AC-10: chỉ nhắc đơn `request` còn hạn và **không** đang chờ khách xác
 * nhận phí/giá. Trả về mốc thời gian lần nhắc kế tiếp, hoặc `null` nếu không có
 * gì để nhắc.
 *
 * `now` là tham số để test được; mặc định lấy giờ máy.
 */
export function nextReminderAt(
  orders: RemindableOrder[],
  lastRemindedAt: number | null,
  now: number = Date.now(),
): number | null {
  const pending = orders.some((order) => {
    if (order.status !== 'request') return false
    if (order.awaiting_customer) return false
    if (!order.request_expires_at) return true
    return new Date(order.request_expires_at).getTime() > now
  })

  if (!pending) return null
  if (lastRemindedAt === null) return now + REMIND_EVERY_MS
  return Math.max(now, lastRemindedAt + REMIND_EVERY_MS)
}

/**
 * Đọc cờ boolean trong `shop_settings.value` (jsonb). Dữ liệu thật là boolean,
 * nhưng seed cũ từng lưu chuỗi `"false"`; chấp nhận cả hai để không hiện sai
 * trạng thái nhận đơn.
 */
export function readBoolSetting(value: unknown, fallback: boolean): boolean {
  if (value === true || value === false) return value
  if (value === 'true') return true
  if (value === 'false') return false
  if (value === null || value === undefined) return fallback
  return fallback
}

/**
 * Quá hạn duyệt thì không tự huỷ ở client (việc đó thuộc FR-44 phía máy chủ),
 * nhưng quán phải thấy rõ đơn đã quá hạn thay vì đếm ngược âm.
 */
export function isOverdue(order: { request_expires_at: string | null }, now: number = Date.now()): boolean {
  if (!order.request_expires_at) return false
  return new Date(order.request_expires_at).getTime() <= now
}
