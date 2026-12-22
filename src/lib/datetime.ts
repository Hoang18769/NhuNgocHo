/**
 * Giờ lưu UTC (ISO 8601), hiển thị theo Asia/Ho_Chi_Minh (quy tắc cứng #6).
 * Không tự cộng/trừ múi giờ bằng tay ở component.
 */

export const SHOP_TIME_ZONE = 'Asia/Ho_Chi_Minh'

const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: SHOP_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

const dateFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: SHOP_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

/**
 * Thứ tự hiển thị của vi-VN cho date+time là "09:05 28/11/2026".
 * Ta cần "28/11/2026 09:05" nên ghép từ hai hàm đã cố định định dạng.
 */

function toDate(value: string | Date | null | undefined): Date | null {
  if (value == null) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** 2026-11-28T02:05:00Z -> "09:05" */
export function formatTime(value: string | Date | null | undefined): string {
  const date = toDate(value)
  return date ? timeFormatter.format(date) : '—'
}

/** -> "28/11/2026" */
export function formatDate(value: string | Date | null | undefined): string {
  const date = toDate(value)
  return date ? dateFormatter.format(date) : '—'
}

/** -> "28/11/2026 09:05" */
export function formatDateTime(value: string | Date | null | undefined): string {
  const date = toDate(value)
  if (!date) return '—'
  return `${dateFormatter.format(date)} ${timeFormatter.format(date)}`
}

/** Mốc UTC hiện tại + n phút, dùng cho hạn duyệt / hạn xác nhận. */
export function isoInMinutes(minutes: number, from: Date = new Date()): string {
  return new Date(from.getTime() + minutes * 60_000).toISOString()
}

/** Mốc hiện tại (mili giây) để so sánh giờ hẹn. */
export function nowMs(): number {
  return Date.now()
}

/** Đếm ngược thân thiện cho hạn duyệt: "còn 12 phút", "đã hết hạn". */
export function formatCountdown(deadline: string | Date | null | undefined): string {
  const date = toDate(deadline)
  if (!date) return '—'
  const diffMs = date.getTime() - Date.now()
  if (diffMs <= 0) return 'đã hết hạn'
  const totalMinutes = Math.ceil(diffMs / 60_000)
  if (totalMinutes < 60) return `còn ${totalMinutes} phút`
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return minutes === 0 ? `còn ${hours} giờ` : `còn ${hours} giờ ${minutes} phút`
}
