import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  CART_KEY,
  CART_ORDER_KEY,
  cartLineKey,
  lineUnitPrice,
  readStoredLines,
  type CartLineCheck,
  type CartValue,
  type NewCartLine,
  type OrderType,
} from './cartModel'
import { validateCartLines } from '@/data/cartValidation'

const CartContext = createContext<CartValue | null>(null)

/** Đọc cách nhận hàng + ghi chú chung đã lưu; hỏng thì về mặc định. */
function readStoredOrder(): { orderType: OrderType; orderNote: string } {
  try {
    const raw = localStorage.getItem(CART_ORDER_KEY)
    if (!raw) return { orderType: 'pickup_now', orderNote: '' }
    const parsed = JSON.parse(raw) as { orderType?: OrderType; orderNote?: string }
    const valid: OrderType[] = ['pickup_now', 'pickup_scheduled', 'delivery']
    return {
      orderType:
        parsed.orderType && valid.includes(parsed.orderType)
          ? parsed.orderType
          : 'pickup_now',
      orderNote: typeof parsed.orderNote === 'string' ? parsed.orderNote : '',
    }
  } catch {
    return { orderType: 'pickup_now', orderNote: '' }
  }
}

/**
 * Giỏ hàng dùng chung cho layout (thanh giỏ + Receipt Panel) và C-02.
 * Lưu trong trình duyệt theo spec §4; mỗi lần mở lại, C-02/C-04 kiểm món còn
 * bán và giá hiện tại (phần đó thuộc C-04/C-05).
 */
export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState(readStoredLines)
  const [isOpen, setIsOpen] = useState(false)
  const [order, setOrder] = useState(readStoredOrder)
  const [checks, setChecks] = useState<Record<string, CartLineCheck>>({})
  const [checking, setChecking] = useState(false)
  const [checkError, setCheckError] = useState<string | null>(null)
  const [checksUnsupported, setChecksUnsupported] = useState(false)

  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(lines))
    } catch {
      // Trình duyệt chặn localStorage: giỏ vẫn chạy trong phiên.
    }
  }, [lines])

  useEffect(() => {
    try {
      localStorage.setItem(CART_ORDER_KEY, JSON.stringify(order))
    } catch {
      // Bỏ qua nếu trình duyệt chặn.
    }
  }, [order])

  const addLine = useCallback((line: NewCartLine) => {
    const key = cartLineKey(line)
    setLines((prev) => {
      const existing = prev.find((item) => item.key === key)
      if (existing) {
        return prev.map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + line.quantity } : item,
        )
      }
      return [...prev, { ...line, key }]
    })
  }, [])

  const setQuantity = useCallback((key: string, quantity: number) => {
    setLines((prev) =>
      quantity <= 0
        ? prev.filter((item) => item.key !== key)
        : prev.map((item) => (item.key === key ? { ...item, quantity } : item)),
    )
  }, [])

  const removeLine = useCallback((key: string) => {
    setLines((prev) => prev.filter((item) => item.key !== key))
  }, [])

  const clear = useCallback(() => setLines([]), [])
  const open = useCallback(() => setIsOpen(true), [])
  const close = useCallback(() => setIsOpen(false), [])

  const setOrderType = useCallback(
    (orderType: OrderType) => setOrder((prev) => ({ ...prev, orderType })),
    [],
  )
  const setOrderNote = useCallback(
    (orderNote: string) => setOrder((prev) => ({ ...prev, orderNote })),
    [],
  )

  /** R-27 (spec dòng 192): kiểm món còn bán + giá hiện tại. Không tự xoá dòng
   *  nào; chỉ gắn cờ để UI đánh dấu và khoá nút gửi đơn. */
  const revalidate = useCallback(async () => {
    if (lines.length === 0) {
      setChecks({})
      setCheckError(null)
      return
    }
    setChecking(true)
    setCheckError(null)
    try {
      const items = lines.map((line) => ({
        product_id: line.productId,
        qty: line.quantity,
        note: line.note,
        choice_ids: line.choices.filter((c) => c.kind !== 'topping').map((c) => c.id),
        toppings: line.choices
          .filter((c) => c.kind === 'topping')
          .map((c) => ({ product_id: c.id, qty: c.quantity ?? 1 })),
        // Giá khách đang thấy cho dòng này; server lệch thì bật cờ "changed" (BR-06).
        expected_price: lineUnitPrice(line),
      }))
      const result = await validateCartLines(items)
      if (result === null) {
        // Backend chưa có R-27: không bịa kết quả, chỉ tắt cờ "chưa hỗ trợ".
        setChecksUnsupported(true)
        setChecks({})
        return
      }
      setChecksUnsupported(false)
      const next: Record<string, CartLineCheck> = {}
      lines.forEach((line, index) => {
        const found = result.get(index)
        if (!found) return
        next[line.key] = {
          available: found.available,
          price: found.price,
          changed:
            found.changed ||
            (found.price !== null && found.price !== lineUnitPrice(line)),
        }
      })
      setChecks(next)
    } catch (err) {
      // Giữ dữ liệu giỏ, chỉ báo lỗi để khách thử lại.
      setCheckError(err instanceof Error ? err.message : 'Không kiểm tra được giỏ.')
    } finally {
      setChecking(false)
    }
  }, [lines])

  const value = useMemo<CartValue>(() => {
    const totalQuantity = lines.reduce((sum, line) => sum + line.quantity, 0)
    const totalAmount = lines.reduce(
      (sum, line) => sum + lineUnitPrice(line) * line.quantity,
      0,
    )
    return {
      lines,
      totalQuantity,
      totalAmount,
      isOpen,
      orderType: order.orderType,
      orderNote: order.orderNote,
      checks,
      checking,
      checkError,
      checkUnsupported: checksUnsupported,
      setOrderType,
      setOrderNote,
      addLine,
      setQuantity,
      removeLine,
      clear,
      open,
      close,
      revalidate,
    }
  }, [
    lines,
    isOpen,
    order,
    checks,
    checking,
    checkError,
    checksUnsupported,
    setOrderType,
    setOrderNote,
    addLine,
    setQuantity,
    removeLine,
    clear,
    open,
    close,
    revalidate,
  ])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartValue {
  const value = useContext(CartContext)
  if (!value) throw new Error('useCart phải nằm trong CartProvider')
  return value
}
