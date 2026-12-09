import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'

/**
 * R-27 `validate_cart` — kiểm tra giỏ với server (spec dòng 192, C-04).
 *
 * Gọi khi thêm vào giỏ, mở lại giỏ và vào C-05. Không thay đổi dữ liệu, chỉ trả
 * về mỗi dòng: còn bán không, giá hiện tại, có đổi so với giá khách đã thấy không.
 *
 * Server chưa có RPC này trên môi trường hiện tại: khi thiếu hàm, `isMissing`
 * bật lên để UI biết đang chạy chế độ chưa có backend, KHÔNG báo "giá đúng"
 * một cách giả tạo.
 */
export type CartValidationLine = {
  /** Chỉ số dòng trong mảng gửi lên, để ghép lại với giỏ ở client. */
  index: number
  available: boolean
  price: number | null
  changed: boolean
}

export type CartValidation = {
  lines: CartValidationLine[]
  /** True khi RPC chưa tồn tại (môi trường chưa chạy migration R-27). */
  isMissing: boolean
}

/** Một dòng giỏ gửi lên R-27, cùng hình dạng với R-01 (`items[]`). */
export type CartValidationItem = {
  product_id: number
  qty: number
  note: string
  choice_ids: number[]
  toppings: { product_id: number; qty: number }[]
  /** Giá khách đang thấy cho dòng này; server lệch thì trả `changed` (BR-06). */
  expected_price?: number
}

type RpcClient = {
  rpc: (
    name: 'validate_cart',
    args: { p_items: CartValidationItem[] },
  ) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>
}

function isMissingFunction(error: { code?: string; message?: string }): boolean {
  if (error.code === 'PGRST202' || error.code === '42883') return true
  const message = (error.message ?? '').toLowerCase()
  return message.includes('could not find the function') || message.includes('does not exist')
}

export async function validateCart(
  items: CartValidationItem[],
): Promise<CartValidation> {
  if (items.length === 0) return { lines: [], isMissing: false }

  const client = supabase as unknown as RpcClient
  const { data, error } = await client.rpc('validate_cart', { p_items: items })

  if (error) {
    if (isMissingFunction(error)) return { lines: [], isMissing: true }
    throw new Error(error.message ?? 'Không kiểm tra được giỏ hàng.')
  }

  const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : []
  const lines: CartValidationLine[] = rows.map((row, index) => {
    const rawIndex = Number(row.index ?? row.line_index ?? index)
    return {
      index: Number.isFinite(rawIndex) ? rawIndex : index,
      available: Boolean(row.available ?? row.is_available ?? true),
      price:
        typeof row.price === 'number'
          ? row.price
          : typeof row.current_price === 'number'
            ? row.current_price
            : null,
      changed: Boolean(row.changed ?? row.price_changed ?? false),
    }
  })
  return { lines, isMissing: false }
}

/** Ghép dòng server trả về với giỏ ở client; trả null nếu RPC chưa tồn tại. */
export async function validateCartLines(
  items: CartValidationItem[],
): Promise<Map<number, CartValidationLine> | null> {
  const result = await validateCart(items)
  if (result.isMissing) return null
  const map = new Map<number, CartValidationLine>()
  for (const line of result.lines) map.set(line.index, line)
  return map
}

export type DbOrderItemInsert = Database['public']['Tables']['order_items']['Insert']
