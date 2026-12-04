import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Product, VariantChoice } from '@/data/menu'

type CartTopping = { product: Product; quantity: number }
export type CartLine = {
  id: string
  product: Product
  choices: VariantChoice[]
  toppings: CartTopping[]
  quantity: number
  note: string
  available: boolean | null
  previousUnitPrice: number | null
  priceConfirmed: boolean
}
type CartContextValue = {
  items: CartLine[]
  count: number
  subtotal: number
  receiptOpen: boolean
  setReceiptOpen: (open: boolean) => void
  addItem: (item: Omit<CartLine, 'id' | 'available' | 'previousUnitPrice' | 'priceConfirmed'>) => void
  setQuantity: (id: string, quantity: number) => void
  removeItem: (id: string) => void
  updateProduct: (id: string, product: Product) => void
  confirmPrice: (id: string) => void
  clear: () => void
}

const STORAGE_KEY = 'nhungocho-customer-cart-v1'
const CartContext = createContext<CartContextValue | null>(null)

function readCart(): CartLine[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(value)) return []
    return value.filter((item): item is CartLine =>
      Boolean(item && typeof item.id === 'string' && item.product && Number.isInteger(item.product.id) &&
        Number.isInteger(item.quantity) && item.quantity > 0 && Array.isArray(item.choices) &&
        Array.isArray(item.toppings) && typeof item.note === 'string'),
    ).map((item) => ({ ...item, available: null, previousUnitPrice: null, priceConfirmed: false }))
  } catch {
    return []
  }
}

export function cartUnitPrice(line: Pick<CartLine, 'product' | 'choices' | 'toppings'>) {
  return Math.max(0, line.product.base_price +
    line.choices.reduce((sum, choice) => sum + choice.price_delta, 0) +
    line.toppings.reduce((sum, topping) => sum + topping.product.base_price * topping.quantity, 0))
}

function sameSelection(a: CartLine, b: Omit<CartLine, 'id' | 'available' | 'previousUnitPrice' | 'priceConfirmed'>) {
  const choicesA = a.choices.map((choice) => choice.id).sort((x, y) => x - y)
  const choicesB = b.choices.map((choice) => choice.id).sort((x, y) => x - y)
  const toppingsA = a.toppings.map(({ product, quantity }) => [product.id, quantity]).sort((x, y) => Number(x[0]) - Number(y[0]))
  const toppingsB = b.toppings.map(({ product, quantity }) => [product.id, quantity]).sort((x, y) => Number(x[0]) - Number(y[0]))
  return a.product.id === b.product.id && a.note.trim() === b.note.trim() &&
    JSON.stringify(choicesA) === JSON.stringify(choicesB) && JSON.stringify(toppingsA) === JSON.stringify(toppingsB)
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartLine[]>(readCart)
  const [receiptOpen, setReceiptOpen] = useState(false)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    } catch {
      // Storage may be unavailable or full; keep the in-memory cart usable.
    }
  }, [items])

  const addItem = useCallback((item: Omit<CartLine, 'id' | 'available' | 'previousUnitPrice' | 'priceConfirmed'>) => {
    setItems((current) => {
      const existing = current.find((line) => sameSelection(line, item))
      if (!existing) return [...current, { ...item, id: crypto.randomUUID(), available: true, previousUnitPrice: null, priceConfirmed: true }]
      return current.map((line) => line.id === existing.id ? { ...line, quantity: Math.min(99, line.quantity + item.quantity) } : line)
    })
  }, [])
  const setQuantity = useCallback((id: string, quantity: number) => {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return
    setItems((current) => current.map((line) => line.id === id ? { ...line, quantity } : line))
  }, [])
  const removeItem = useCallback((id: string) => setItems((current) => current.filter((line) => line.id !== id)), [])
  const updateProduct = useCallback((id: string, product: Product) => {
    setItems((current) => current.map((line) => {
      if (line.id !== id) return line
      const oldPrice = cartUnitPrice(line)
      const nextLine = { ...line, product, available: product.is_active && product.is_available }
      const changed = oldPrice !== cartUnitPrice(nextLine)
      return { ...nextLine, previousUnitPrice: changed ? oldPrice : null, priceConfirmed: !changed }
    }))
  }, [])
  const confirmPrice = useCallback((id: string) => setItems((current) => current.map((line) => line.id === id ? { ...line, previousUnitPrice: null, priceConfirmed: true } : line)), [])
  const clear = useCallback(() => setItems([]), [])
  const count = items.reduce((total, line) => total + line.quantity, 0)
  const subtotal = items.reduce((total, line) => total + cartUnitPrice(line) * line.quantity, 0)
  const value = useMemo(() => ({ items, count, subtotal, receiptOpen, setReceiptOpen, addItem, setQuantity, removeItem, updateProduct, confirmPrice, clear }), [items, count, subtotal, receiptOpen, addItem, setQuantity, removeItem, updateProduct, confirmPrice, clear])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const context = useContext(CartContext)
  if (!context) throw new Error('useCart must be used within CartProvider')
  return context
}
