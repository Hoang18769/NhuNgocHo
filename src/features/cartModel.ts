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

/** Tổng tiền topping của dòng. Topping là dòng con tính riêng một lần
 *  (BR-01, khớp `place_order`), KHÔNG nhân theo số lượng món. */
export function lineToppingsTotal(line: CartLine | NewCartLine): number {
  return line.choices
    .filter((choice) => choice.kind === 'topping')
    .reduce((sum, choice) => sum + choice.priceDelta * (choice.quantity ?? 1), 0)
}

/** Giá gốc + chênh lệch biến thể của MỘT món (không gồm topping). */
export function lineBaseUnitPrice(line: CartLine | NewCartLine): number {
  const delta = line.choices
    .filter((choice) => choice.kind !== 'topping')
    .reduce((sum, choice) => sum + choice.priceDelta * (choice.quantity ?? 1), 0)
  return Math.max(0, line.basePrice + delta)
}

/** Giá một đơn vị dùng để đối chiếu `validate_cart`: server cộng biến thể và
 *  topping (một lần) vào `price`, nên hai bên khớp nhau. */
export function lineUnitPrice(line: CartLine | NewCartLine): number {
  return lineBaseUnitPrice(line) + lineToppingsTotal(line)
}

/** Thành tiền cả dòng, khớp `place_order`: (gốc + biến thể) × số lượng + topping. */
export function lineTotal(line: CartLine | NewCartLine): number {
  return lineBaseUnitPrice(line) * line.quantity + lineToppingsTotal(line)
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
