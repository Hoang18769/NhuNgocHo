import type { RpcErrorCode } from './errors'

/**
 * Kiểu dữ liệu tối giản để tính giá theo đặc tả mục 2.1.
 * Các trường khớp với schema bảng products, variant_groups, variant_choices.
 */
export interface ProductPricingInfo {
  id: number
  name: string
  base_price: number
  is_available: boolean
  is_active: boolean
}

export interface VariantChoiceInfo {
  id: number
  group_id: number
  name: string
  price_delta: number
  is_default: boolean
  is_available: boolean
}

export interface VariantGroupInfo {
  id: number
  name: string
  min_select: number
  max_select: number
  choices: VariantChoiceInfo[]
}

export interface CartItemInput {
  product: ProductPricingInfo
  groups?: VariantGroupInfo[]
  selectedChoiceIds?: number[]
  quantity: number
  note?: string
}

export interface ResolvedCartLine {
  product: ProductPricingInfo
  selectedChoices: VariantChoiceInfo[]
  unitPrice: number
  quantity: number
  lineTotal: number
}

export interface OrderPricingResult {
  lines: ResolvedCartLine[]
  subtotal: number
  deliveryFee: number
  adjustmentAmount: number
  total: number
}

/**
 * Giá một đơn vị = base_price + tổng price_delta của các lựa chọn variant đã chọn.
 * (Đặc tả mục 2.1)
 */
export function calculateUnitPrice(
  basePrice: number,
  choices: Pick<VariantChoiceInfo, 'price_delta'>[],
): number {
  const deltaSum = choices.reduce((sum, c) => sum + (c.price_delta || 0), 0)
  return Math.max(0, basePrice + deltaSum)
}

/**
 * Giá cuối của một lựa chọn = giá gốc + phụ thu (BR-01).
 * Dùng cho bảng giá cuối ở form món để đối chiếu menu giấy (FR-37).
 */
export function choiceFinalPrice(basePrice: number, priceDelta: number): number {
  return Math.max(0, basePrice + (priceDelta || 0))
}

/**
 * Đổi "giá cuối" quán nhập thành phụ thu để lưu (FR-37 "cho nhập theo giá cuối").
 * Schema ràng buộc `price_delta >= 0`, nên giá cuối thấp hơn giá gốc là không hợp lệ.
 */
export function deltaFromFinalPrice(basePrice: number, finalPrice: number): number | null {
  if (!Number.isInteger(finalPrice) || finalPrice < 0) return null
  const delta = finalPrice - basePrice
  if (delta < 0) return null
  return delta
}

/**
 * Giá dòng = giá một đơn vị × số lượng.
 * (Đặc tả mục 2.1)
 */
export function calculateLineTotal(unitPrice: number, quantity: number): number {
  if (quantity <= 0) return 0
  return unitPrice * Math.floor(quantity)
}

/**
 * Kiểm tra và giải quyết lựa chọn variant theo quy tắc mục 2.1:
 * - Lựa chọn is_available = false: lỗi CHOICE_INVALID.
 * - Nhóm có is_default: không chọn thì dùng mặc định (vẫn lưu tên lựa chọn vào đơn).
 * - Nhóm không có mặc định: bắt buộc chọn đúng từ min_select đến max_select.
 */
export function resolveVariantChoices(
  groups: VariantGroupInfo[] = [],
  selectedChoiceIds: number[] = [],
): {
  success: true
  choices: VariantChoiceInfo[]
} | {
  success: false
  error: RpcErrorCode
} {
  const chosenMap = new Set(selectedChoiceIds)
  const resolvedChoices: VariantChoiceInfo[] = []

  for (const group of groups) {
    const selectedInGroup = group.choices.filter((c) => chosenMap.has(c.id))

    // Kiểm tra lựa chọn bị khoá / hết hàng
    for (const choice of selectedInGroup) {
      if (!choice.is_available) {
        return { success: false, error: 'CHOICE_INVALID' }
      }
    }

    if (selectedInGroup.length === 0) {
      // Không chọn: kiểm tra nhóm có mặc định không
      if (group.max_select === 1) {
        const defaultChoice = group.choices.find((c) => c.is_default && c.is_available)
        if (defaultChoice) {
          resolvedChoices.push(defaultChoice)
          continue
        }
      }

      // Không có mặc định, kiểm tra min_select
      if (group.min_select > 0) {
        return { success: false, error: 'CHOICE_INVALID' }
      }
    } else {
      // Có chọn: kiểm tra số lượng có nằm trong [min_select, max_select]
      if (
        selectedInGroup.length < group.min_select ||
        selectedInGroup.length > group.max_select
      ) {
        return { success: false, error: 'CHOICE_INVALID' }
      }
      resolvedChoices.push(...selectedInGroup)
    }
  }

  return { success: true, choices: resolvedChoices }
}

/**
 * Xử lý tính giá và snapshot cho 1 dòng món trong giỏ hàng.
 */
export function resolveCartLine(
  item: CartItemInput,
): { success: true; line: ResolvedCartLine } | { success: false; error: RpcErrorCode } {
  const { product, groups = [], selectedChoiceIds = [], quantity } = item

  // Kiểm tra món có khả dụng không (mục 2.1)
  if (!product.is_active || !product.is_available) {
    return { success: false, error: 'ITEM_UNAVAILABLE' }
  }

  if (quantity <= 0) {
    return { success: false, error: 'CHOICE_INVALID' }
  }

  const variantResult = resolveVariantChoices(groups, selectedChoiceIds)
  if (!variantResult.success) {
    return { success: false, error: variantResult.error }
  }

  const unitPrice = calculateUnitPrice(product.base_price, variantResult.choices)
  const lineTotal = calculateLineTotal(unitPrice, quantity)

  return {
    success: true,
    line: {
      product,
      selectedChoices: variantResult.choices,
      unitPrice,
      quantity,
      lineTotal,
    },
  }
}

/**
 * Tính tổng các dòng (subtotal).
 */
export function calculateSubtotal(lines: Pick<ResolvedCartLine, 'lineTotal'>[]): number {
  return lines.reduce((sum, line) => sum + line.lineTotal, 0)
}

/**
 * Tổng đơn = tổng các dòng + phí ship + adjustment_amount do admin (mục 2.1).
 */
export function calculateTotal(
  subtotal: number,
  deliveryFee = 0,
  adjustmentAmount = 0,
): number {
  return Math.max(0, subtotal + deliveryFee + adjustmentAmount)
}

/**
 * Kiểm tra giá khớp giữa client và expected_total (mục 2.1 & R-01 PRICE_CHANGED).
 */
export function isPriceMatched(
  actualTotal: number,
  expectedTotal?: number | null,
): boolean {
  if (expectedTotal === undefined || expectedTotal === null) return true
  return actualTotal === expectedTotal
}
