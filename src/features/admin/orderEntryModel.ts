import { variantGroupsForProduct } from '@/data/menu'
import type { Product, ToppingSuggestion, VariantChoice, VariantGroup } from '@/data/menu'
import { matchesProductSearch } from '@/data/productSearch'
import { parseVndInput } from '@/lib/money'
import type { PaymentMethod } from '@/lib/payment'
import type { AdminCreateOrderInput, AdminOrderItemPayload } from '@/data/orderEntry'

/**
 * FR-50 / AC-30 (D-55): model thuần cho màn bấm đơn nhanh A-16.
 * Không gọi mạng để test được; server vẫn là nơi tính giá cuối cùng.
 */
export type QuickOrderMenu = {
  products: Product[]
  variantGroups: VariantGroup[]
  variantChoices: VariantChoice[]
  toppingSuggestions: ToppingSuggestion[]
}

export type QuickTopping = {
  productId: number
  name: string
  basePrice: number
}

export type QuickLine = {
  key: string
  productId: number
  name: string
  basePrice: number
  quantity: number
  choiceIds: number[]
  toppings: QuickTopping[]
  note: string
}

export type EffectiveGroup = {
  group: VariantGroup
  choices: VariantChoice[]
}

/** Sản phẩm đang bán được (bật và còn hàng) — đúng điều kiện server kiểm. */
export function availableProducts(menu: QuickOrderMenu): Product[] {
  return menu.products.filter((product) => product.is_active && product.is_available)
}

/** Gợi ý món đang bán theo tên/mô tả không dấu; rỗng thì lấy món đầu menu. */
export function recommendProducts(
  menu: QuickOrderMenu,
  query: string,
  limit = 8,
): Product[] {
  return availableProducts(menu)
    .filter((product) => matchesProductSearch(product, query))
    .slice(0, limit)
}

/** Nhóm lựa chọn hiệu lực của món (riêng + chung danh mục, trừ nhóm bị thay thế). */
export function effectiveGroups(menu: QuickOrderMenu, productId: number): EffectiveGroup[] {
  const product = menu.products.find((row) => row.id === productId)
  if (!product) return []
  return variantGroupsForProduct(menu.variantGroups, product).map((group) => ({
    group,
    choices: menu.variantChoices
      .filter((choice) => choice.group_id === group.id && choice.is_available)
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id),
  }))
}

/** Chọn sẵn mặc định cho nhóm (đủ tối thiểu); nhóm bắt buộc không có mặc định thì lấy lựa chọn đầu. */
export function defaultChoiceIds(groups: EffectiveGroup[]): number[] {
  const result: number[] = []
  for (const { group, choices } of groups) {
    const picked = choices.filter((choice) => choice.is_default).slice(0, group.max_select)
    if (picked.length < group.min_select) {
      for (const choice of choices) {
        if (picked.length >= group.min_select) break
        if (!picked.some((item) => item.id === choice.id)) picked.push(choice)
      }
    }
    result.push(...picked.map((choice) => choice.id))
  }
  return result
}

export function createQuickLine(
  menu: QuickOrderMenu,
  product: Product,
  key: string,
): QuickLine {
  return {
    key,
    productId: product.id,
    name: product.name,
    basePrice: product.base_price,
    quantity: 1,
    choiceIds: defaultChoiceIds(effectiveGroups(menu, product.id)),
    toppings: [],
    note: '',
  }
}

/** Topping gợi ý của món, chỉ giữ topping đang bán được. */
export function toppingsForProduct(menu: QuickOrderMenu, productId: number): Product[] {
  const available = new Map(availableProducts(menu).map((product) => [product.id, product]))
  const seen = new Set<number>()
  const result: Product[] = []
  for (const suggestion of menu.toppingSuggestions) {
    if (suggestion.product_id !== productId) continue
    const topping = available.get(suggestion.topping_id)
    if (!topping || seen.has(topping.id)) continue
    seen.add(topping.id)
    result.push(topping)
  }
  return result
}

/**
 * Lỗi lựa chọn của một dòng theo nhóm hiệu lực (khớp `place_order`):
 * đủ min/max và mọi lựa chọn thuộc nhóm của món.
 */
export function lineChoiceErrors(menu: QuickOrderMenu, line: QuickLine): string[] {
  const groups = effectiveGroups(menu, line.productId)
  const errors: string[] = []
  const allowed = new Set<number>()
  for (const { group, choices } of groups) {
    const ids = new Set(choices.map((choice) => choice.id))
    for (const id of ids) allowed.add(id)
    const count = line.choiceIds.filter((id) => ids.has(id)).length
    if (count < group.min_select) {
      errors.push(
        group.min_select === 1
          ? `Chọn ${group.name} cho ${line.name}`
          : `Chọn ít nhất ${group.min_select} ${group.name} cho ${line.name}`,
      )
    } else if (count > group.max_select) {
      errors.push(`Chỉ chọn tối đa ${group.max_select} ${group.name} cho ${line.name}`)
    }
  }
  if (line.choiceIds.some((id) => !allowed.has(id))) {
    errors.push(`Lựa chọn của ${line.name} không còn hợp lệ`)
  }
  return errors
}

export function toggleLineChoice(
  menu: QuickOrderMenu,
  line: QuickLine,
  groupId: number,
  choiceId: number,
): number[] {
  const groups = effectiveGroups(menu, line.productId)
  const current = groups.find((item) => item.group.id === groupId)
  if (!current) return line.choiceIds
  const groupChoiceIds = new Set(current.choices.map((choice) => choice.id))
  const others = line.choiceIds.filter((id) => !groupChoiceIds.has(id))
  const selectedInGroup = line.choiceIds.filter((id) => groupChoiceIds.has(id))

  if (current.group.max_select === 1) {
    if (selectedInGroup.includes(choiceId) && current.group.min_select === 0) {
      return others
    }
    return [...others, choiceId]
  }

  if (selectedInGroup.includes(choiceId)) {
    return [...others, ...selectedInGroup.filter((id) => id !== choiceId)]
  }
  if (selectedInGroup.length >= current.group.max_select) {
    return line.choiceIds
  }
  return [...others, ...selectedInGroup, choiceId]
}

export function toggleLineTopping(line: QuickLine, topping: Product): QuickLine {
  const exists = line.toppings.some((item) => item.productId === topping.id)
  return {
    ...line,
    toppings: exists
      ? line.toppings.filter((item) => item.productId !== topping.id)
      : [
          ...line.toppings,
          { productId: topping.id, name: topping.name, basePrice: topping.base_price },
        ],
  }
}

/** Giá đơn vị một món: giá gốc + chênh lệch lựa chọn đã chọn (không gồm topping). */
export function quickLineUnitPrice(menu: QuickOrderMenu, line: QuickLine): number {
  const deltaById = new Map(menu.variantChoices.map((choice) => [choice.id, choice.price_delta]))
  const delta = line.choiceIds.reduce((sum, id) => sum + (deltaById.get(id) ?? 0), 0)
  return Math.max(0, line.basePrice + delta)
}

/** Giá một dòng khớp `place_order`: (gốc + biến thể) × số lượng + topping (một lần). */
export function quickLineTotal(menu: QuickOrderMenu, line: QuickLine): number {
  const unit = quickLineUnitPrice(menu, line)
  const toppings = line.toppings.reduce((sum, item) => sum + item.basePrice, 0)
  return unit * line.quantity + toppings
}

/**
 * Tóm tắt dòng thu gọn: chỉ các lựa chọn/topping đã chọn (theo thứ tự nhóm)
 * và ghi chú món nếu có; không liệt kê lựa chọn không chọn.
 */
export function lineOptionSummary(menu: QuickOrderMenu, line: QuickLine): string {
  const parts: string[] = []
  for (const { choices } of effectiveGroups(menu, line.productId)) {
    for (const choice of choices) {
      if (line.choiceIds.includes(choice.id)) parts.push(choice.name)
    }
  }
  for (const topping of line.toppings) parts.push(`+${topping.name}`)
  const note = line.note.trim()
  if (note) parts.push(note)
  return parts.join(' · ')
}

export function quickOrderSubtotal(menu: QuickOrderMenu, lines: QuickLine[]): number {
  return lines.reduce((sum, line) => sum + quickLineTotal(menu, line), 0)
}

/** Một dòng phụ thu/giảm giá đang nhập trên A-16 (chưa chắc hợp lệ). */
export type QuickAdjustmentRow = {
  key: string
  amountText: string
  label: string
}

/**
 * Số tiền phụ thu có dấu: âm (hoặc bắt đầu bằng `-`) là giảm, dương (hoặc
 * không dấu) là cộng. Chấp nhận dấu `−` (U+2212), `+`, dấu chấm/ngăn cách
 * nghìn như `parseVndInput`; sai định dạng trả `null`.
 */
export function parseSignedVndInput(raw: string): number | null {
  const normalized = raw.trim().replace(/[−–]/g, '-')
  if (normalized === '') return null

  let sign = 1
  let digitsPart = normalized
  if (digitsPart.startsWith('-')) {
    sign = -1
    digitsPart = digitsPart.slice(1)
  } else if (digitsPart.startsWith('+')) {
    digitsPart = digitsPart.slice(1)
  }
  if (digitsPart === '' || digitsPart.includes('-') || digitsPart.includes('+')) return null

  const magnitude = parseVndInput(digitsPart)
  if (magnitude === null) return null
  return magnitude === 0 ? 0 : sign * magnitude
}

export type ParsedAdjustment = {
  label: string
  amount: number
}

export const MAX_ADJUSTMENTS = 20

/**
 * Kiểm và cộng các dòng phụ thu/giảm giá (FR-50/BR-63, D-57).
 * Dòng để trống cả số tiền lẫn nhãn thì bỏ qua; còn lại phải có số tiền
 * nguyên khác 0 và nhãn 1..80 ký tự. Tổng đơn không được âm.
 */
export function evaluateAdjustments(
  rows: QuickAdjustmentRow[],
  subtotal: number,
): { adjustments: ParsedAdjustment[]; adjustmentTotal: number; error: string | null } {
  const adjustments: ParsedAdjustment[] = []
  let adjustmentTotal = 0
  let error: string | null = null

  if (rows.length > MAX_ADJUSTMENTS) {
    return {
      adjustments,
      adjustmentTotal,
      error: `Tối đa ${MAX_ADJUSTMENTS} khoản phụ thu.`,
    }
  }

  for (const row of rows) {
    const rawAmount = row.amountText.trim()
    const label = row.label.trim()
    if (rawAmount === '' && label === '') continue

    const amount = rawAmount === '' ? null : parseSignedVndInput(rawAmount)
    if (amount === null) {
      error =
        'Số tiền phụ thu không hợp lệ. Nhập số nguyên VND: âm để giảm (VD -5000), dương để cộng (VD 10000).'
      break
    }
    if (amount === 0) {
      error = 'Số tiền phụ thu phải khác 0.'
      break
    }
    if (label === '') {
      error = 'Nhập nhãn ngắn cho khoản phụ thu (ví dụ: giảm giá, thêm trà).'
      break
    }
    if (label.length > 80) {
      error = 'Nhãn phụ thu tối đa 80 ký tự.'
      break
    }

    adjustments.push({ label, amount })
    adjustmentTotal += amount
  }

  if (!error && subtotal + adjustmentTotal < 0) {
    error = 'Tổng đơn không được âm. Giảm phụ thu hoặc thêm món.'
  }

  return { adjustments, adjustmentTotal, error }
}

/** Món đã ghim còn đang bán, giữ thứ tự ghim, bỏ trùng/món đã ẩn hoặc hết hàng. */
export function pinnedProducts(menu: QuickOrderMenu, pinnedIds: number[]): Product[] {
  const available = new Map(availableProducts(menu).map((product) => [product.id, product]))
  const seen = new Set<number>()
  const result: Product[] = []
  for (const id of pinnedIds) {
    if (seen.has(id)) continue
    const product = available.get(id)
    if (!product) continue
    seen.add(id)
    result.push(product)
  }
  return result
}

export function lineSignature(line: QuickLine): string {
  const choices = [...line.choiceIds].sort((a, b) => a - b).join(',')
  const toppings = line.toppings
    .map((item) => item.productId)
    .sort((a, b) => a - b)
    .join(',')
  return `${line.productId}|${choices}|${toppings}|${line.note.trim()}`
}

/** Thêm món: gộp số lượng nếu cùng món/lựa chọn/topping/ghi chú, ngược lại tạo dòng mới. */
export function addProductLine(
  menu: QuickOrderMenu,
  lines: QuickLine[],
  product: Product,
  key: string,
): QuickLine[] {
  const fresh = createQuickLine(menu, product, key)
  const signature = lineSignature(fresh)
  const existing = lines.find((line) => lineSignature(line) === signature)
  if (existing) {
    return lines.map((line) =>
      line.key === existing.key ? { ...line, quantity: line.quantity + 1 } : line,
    )
  }
  return [...lines, fresh]
}

/** Payload gửi RPC `admin_create_order` (đã bỏ chuỗi rỗng, số tiền âm do giảm giá). */
export function buildAdminOrderInput({
  lines,
  note,
  contactName,
  adjustments,
  paymentMethod,
  paid,
  complete,
  idempotencyKey,
}: {
  lines: QuickLine[]
  note: string
  contactName: string
  adjustments: ParsedAdjustment[]
  paymentMethod: PaymentMethod
  paid: boolean
  complete: boolean
  idempotencyKey: string
}): AdminCreateOrderInput {
  const items: AdminOrderItemPayload[] = lines.map((line) => {
    const item: AdminOrderItemPayload = {
      product_id: line.productId,
      qty: line.quantity,
    }
    const trimmedNote = line.note.trim()
    if (trimmedNote) item.note = trimmedNote
    if (line.choiceIds.length > 0) item.choice_ids = line.choiceIds
    if (line.toppings.length > 0) {
      item.toppings = line.toppings.map((topping) => ({
        product_id: topping.productId,
        qty: 1,
      }))
    }
    return item
  })

  return {
    items,
    note: note.trim() || null,
    contact_name: contactName.trim() || null,
    adjustments: adjustments.map((adjustment) => ({
      label: adjustment.label.trim(),
      amount: adjustment.amount,
    })),
    payment_method: paymentMethod,
    paid,
    complete,
    idempotency_key: idempotencyKey,
  }
}
