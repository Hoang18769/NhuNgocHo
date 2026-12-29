import { PAYMENT_METHODS, type PaymentMethod } from '@/lib/payment'
import { MAX_ADJUSTMENTS } from './orderEntryModel'
import type {
  QuickAdjustmentRow,
  QuickLine,
  QuickTopping,
} from './orderEntryModel'

/**
 * A-16 (D-65): đơn nháp đang nhập dở được lưu cục bộ trên thiết bị để đổi
 * route / tải lại trang không mất. Chỉ lưu khi có nội dung; không đụng DB.
 */
export const ORDER_ENTRY_DRAFT_KEY = 'nhungocho.adminOrderEntryDraft.v1'

export type OrderEntryDraft = {
  lines: QuickLine[]
  contactName: string
  note: string
  adjustments: QuickAdjustmentRow[]
  paymentMethod: PaymentMethod
  paid: boolean
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isPaymentMethod(value: unknown): value is PaymentMethod {
  return (
    typeof value === 'string' && (PAYMENT_METHODS as readonly string[]).includes(value)
  )
}

function parseTopping(value: unknown): QuickTopping | null {
  if (!isRecord(value)) return null
  const { productId, name, basePrice } = value
  if (
    !isFiniteNumber(productId) ||
    typeof name !== 'string' ||
    !isFiniteNumber(basePrice) ||
    basePrice < 0
  ) {
    return null
  }
  return { productId, name, basePrice }
}

function parseLine(value: unknown): QuickLine | null {
  if (!isRecord(value)) return null
  const { key, productId, name, basePrice, quantity, choiceIds, toppings, note } = value
  if (typeof key !== 'string' || key.trim() === '') return null
  if (
    !isFiniteNumber(productId) ||
    typeof name !== 'string' ||
    !isFiniteNumber(basePrice) ||
    basePrice < 0
  ) {
    return null
  }
  if (
    !isFiniteNumber(quantity) ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 99
  ) {
    return null
  }
  if (!Array.isArray(choiceIds) || !choiceIds.every((id) => isFiniteNumber(id))) {
    return null
  }
  if (!Array.isArray(toppings)) return null
  const parsedToppings: QuickTopping[] = []
  for (const item of toppings) {
    const topping = parseTopping(item)
    if (!topping) return null
    parsedToppings.push(topping)
  }
  if (typeof note !== 'string') return null
  return {
    key,
    productId,
    name,
    basePrice,
    quantity,
    choiceIds: choiceIds.map((id) => id as number),
    toppings: parsedToppings,
    note,
  }
}

function parseAdjustment(value: unknown): QuickAdjustmentRow | null {
  if (!isRecord(value)) return null
  const { key, amountText, label } = value
  if (typeof key !== 'string' || key.trim() === '') return null
  if (typeof amountText !== 'string' || typeof label !== 'string') return null
  return { key, amountText, label }
}

/** Kiểm dữ liệu nháp đọc từ bộ nhớ cục bộ; hỏng/thiếu trường thì bỏ toàn bộ. */
export function parseOrderEntryDraft(value: unknown): OrderEntryDraft | null {
  if (!isRecord(value)) return null
  const { lines, contactName, note, adjustments, paymentMethod, paid } = value
  if (!Array.isArray(lines) || !Array.isArray(adjustments)) return null
  if (typeof contactName !== 'string' || typeof note !== 'string') return null
  if (!isPaymentMethod(paymentMethod) || typeof paid !== 'boolean') return null

  const parsedLines: QuickLine[] = []
  for (const item of lines) {
    const line = parseLine(item)
    if (!line) return null
    parsedLines.push(line)
  }
  const parsedAdjustments: QuickAdjustmentRow[] = []
  for (const item of adjustments.slice(0, MAX_ADJUSTMENTS)) {
    const row = parseAdjustment(item)
    if (!row) return null
    parsedAdjustments.push(row)
  }

  return {
    lines: parsedLines,
    contactName: contactName.slice(0, 80),
    note: note.slice(0, 300),
    adjustments: parsedAdjustments,
    paymentMethod,
    paid,
  }
}

/** Có ít nhất một món/ghi chú/tên bàn/khoản phụ thu đã nhập hay chưa. */
export function hasOrderEntryDraftContent(draft: OrderEntryDraft): boolean {
  return (
    draft.lines.length > 0 ||
    draft.contactName.trim() !== '' ||
    draft.note.trim() !== '' ||
    draft.adjustments.some(
      (row) => row.amountText.trim() !== '' || row.label.trim() !== '',
    )
  )
}

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    return window.localStorage
  } catch {
    return null
  }
}

export function loadOrderEntryDraft(): OrderEntryDraft | null {
  const storage = getStorage()
  if (!storage) return null
  try {
    const raw = storage.getItem(ORDER_ENTRY_DRAFT_KEY)
    if (!raw) return null
    const draft = parseOrderEntryDraft(JSON.parse(raw) as unknown)
    if (!draft || !hasOrderEntryDraftContent(draft)) {
      storage.removeItem(ORDER_ENTRY_DRAFT_KEY)
      return null
    }
    return draft
  } catch {
    try {
      storage.removeItem(ORDER_ENTRY_DRAFT_KEY)
    } catch {
      // Bỏ qua lỗi lưu trữ cục bộ.
    }
    return null
  }
}

export function saveOrderEntryDraft(draft: OrderEntryDraft): void {
  const storage = getStorage()
  if (!storage) return
  try {
    if (!hasOrderEntryDraftContent(draft)) {
      storage.removeItem(ORDER_ENTRY_DRAFT_KEY)
      return
    }
    storage.setItem(ORDER_ENTRY_DRAFT_KEY, JSON.stringify(draft))
  } catch {
    // Hết chỗ / bộ nhớ bị chặn: không chặn màn bấm đơn.
  }
}

export function clearOrderEntryDraft(): void {
  const storage = getStorage()
  if (!storage) return
  try {
    storage.removeItem(ORDER_ENTRY_DRAFT_KEY)
  } catch {
    // Bỏ qua lỗi lưu trữ cục bộ.
  }
}
