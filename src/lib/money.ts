/**
 * Tiền là số nguyên VND (quy tắc cứng #6).
 * Hiển thị dạng 50.000đ, không có phần thập phân.
 */

const vndFormatter = new Intl.NumberFormat('vi-VN', {
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
})

/** 50000 -> "50.000đ" */
export function formatVnd(amount: number): string {
  if (!Number.isFinite(amount)) return '—'
  return `${vndFormatter.format(Math.round(amount))}đ`
}

/**
 * Giá thu gọn cho màn hình chật: bội số của 1.000 hiển thị dạng `k`
 * (20000 -> "20k", 45500 -> "45k", -5000 -> "-5k"); số lẻ giữ đủ đồng.
 */
export function formatVndCompact(amount: number): string {
  if (!Number.isFinite(amount)) return '—'
  const rounded = Math.round(amount)
  if (rounded % 1000 === 0) return `${rounded / 1000}k`
  return formatVnd(rounded)
}

/** Dùng cho input: "50.000" | "50000" -> 50000; không hợp lệ -> null. */
export function parseVndInput(raw: string): number | null {
  const cleaned = raw.replace(/[^\d-]/g, '')
  if (cleaned === '' || cleaned === '-') return null
  const value = Number(cleaned)
  if (!Number.isInteger(value) || value < 0) return null
  return value
}

/** Kiểm tra một giá trị có phải số tiền VND hợp lệ (số nguyên, không âm). */
export function isValidVndAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}
