/** Một lựa chọn (size, topping…) đã chốt cho dòng giỏ.
 *  `kind` tách không gian id: lựa chọn variant dùng id của `variant_choices`,
 *  topping dùng id của `products`, nên hai bảng có thể trùng số.
 *  `quantity` chỉ dùng cho topping (spec C-03: topping gợi ý có số lượng);
 *  `priceDelta` là giá MỘT đơn vị topping. */
export type CartChoice = {
  id: number
  name: string
  priceDelta: number
  kind?: 'variant' | 'topping'
  quantity?: number
}

/** Một dòng giỏ. Giữ ảnh và tên để hóa đơn không phải truy vấn lại menu. */
export type CartLine = {
  key: string
  productId: number
  name: string
  unit: string
  imageUrl: string | null
  basePrice: number
  choices: CartChoice[]
  quantity: number
  note: string
}

/** Kết quả kiểm giỏ với server (R-27), gắn tạm vào dòng để UI hiển thị. */
export type CartLineCheck = {
  available: boolean
  /** Giá hiện tại server báo; null khi server không trả giá. */
  price: number | null
  /** Giá khách đã thấy khác giá hiện tại. */
  changed: boolean
}

export type NewCartLine = Omit<CartLine, 'key'>

/** Cách nhận hàng (spec C-01). C-04 dựa vào đây để hiện dòng phí ship và
 *  thời gian giao; giá trị thật do server xác nhận khi tạo đơn (R-01). */
export type OrderType = 'pickup_now' | 'pickup_scheduled' | 'delivery'

export type CartValue = {
  lines: CartLine[]
  totalQuantity: number
  totalAmount: number
  isOpen: boolean
  orderType: OrderType
  /** Ghi chú chung của cả đơn (khác ghi chú từng món). */
  orderNote: string
  /** Kết quả kiểm giỏ gần nhất (R-27) theo `line.key`; rỗng khi chưa kiểm. */
  checks: Record<string, CartLineCheck>
  /** Đang gọi R-27. */
  checking: boolean
  /** Lần kiểm gần nhất lỗi mạng (vẫn giữ dữ liệu, cho thử lại). */
  checkError: string | null
  /** True khi backend chưa có R-27 (môi trường chưa chạy migration). */
  checkUnsupported: boolean
  setOrderType: (type: OrderType) => void
  setOrderNote: (note: string) => void
  addLine: (line: NewCartLine) => void
  setQuantity: (key: string, quantity: number) => void
  removeLine: (key: string) => void
  clear: () => void
  open: () => void
  close: () => void
  /** Gọi R-27 cho toàn bộ giỏ (mở lại giỏ / vào thanh toán). */
  revalidate: () => Promise<void>
}

export const CART_KEY = 'nhungocho.cart.v1'
export const CART_ORDER_KEY = 'nhungocho.cartOrder.v1'
/** Món yêu thích lưu tạm ở máy cho tới khi có RPC yêu thích (C-11). */
export const FAVORITES_KEY = 'nhungocho.favorites.v1'

export function readStoredFavorites(): number[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((id): id is number => typeof id === 'number') : []
  } catch {
    return []
  }
}

/** Giá một đơn vị: giá gốc + tổng chênh lệch lựa chọn (không âm).
 *  Topping có số lượng nên nhân theo `quantity` (mặc định 1). */
export function lineUnitPrice(line: CartLine | NewCartLine): number {
  const delta = line.choices.reduce(
    (sum, choice) => sum + choice.priceDelta * (choice.quantity ?? 1),
    0,
  )
  return Math.max(0, line.basePrice + delta)
}

/** Hai dòng gộp được khi cùng món, cùng lựa chọn, cùng ghi chú.
 *  Khoá lựa chọn gồm `kind` để topping (id sản phẩm) không đụng variant (id lựa chọn),
 *  kèm số lượng để 2 topping khác số lượng không bị gộp làm một. */
export function cartLineKey(line: NewCartLine): string {
  const choices = line.choices
    .map((choice) => {
      const kind = choice.kind === 'topping' ? 't' : 'v'
      const qty = choice.quantity ?? 1
      return `${kind}${choice.id}x${qty}`
    })
    .sort()
    .join(',')
  return `${line.productId}|${choices}|${line.note.trim()}`
}

export function readStoredLines(): CartLine[] {
  try {
    const raw = localStorage.getItem(CART_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as CartLine[]) : []
  } catch {
    return []
  }
}
