import { describe, expect, it } from 'vitest'
import {
  calculateSubtotal,
  calculateTotal,
  choiceFinalPrice,
  deltaFromFinalPrice,
  isPriceMatched,
  resolveCartLine,
  type ProductPricingInfo,
  type VariantGroupInfo,
} from './pricing'

/**
 * Dữ liệu giả lập thực tế bám sát menu quán ăn (đặc tả mục 2.1 & H-03):
 * - Món đơn: Chả giò giòn rụm (35.000đ)
 * - Món nước có Size: Trà sữa trân châu (25.000đ, M +0đ, L +10.000đ)
 * - Món combo: Gà rán giòn (50.000đ, Size Vừa +0đ / Lớn +15.000đ, Sốt Cay +5.000đ / Tỏi +5.000đ)
 * - Món mix: Gà mix chọn 3 trong 4 sốt (T-02: min 3, max 3, delta 0đ)
 */
const CHA_GIO: ProductPricingInfo = {
  id: 101,
  name: 'Chả giò giòn rụm',
  base_price: 35000,
  is_available: true,
  is_active: true,
}

const TRA_SUA: ProductPricingInfo = {
  id: 102,
  name: 'Trà sữa trân châu',
  base_price: 25000,
  is_available: true,
  is_active: true,
}

const GROUP_SIZE_TRA_SUA: VariantGroupInfo = {
  id: 1,
  name: 'Kích cỡ',
  min_select: 1,
  max_select: 1,
  choices: [
    { id: 11, group_id: 1, name: 'Size M', price_delta: 0, is_default: true, is_available: true },
    { id: 12, group_id: 1, name: 'Size L', price_delta: 10000, is_default: false, is_available: true },
    { id: 13, group_id: 1, name: 'Size Khổng Lồ', price_delta: 20000, is_default: false, is_available: false }, // Hết hàng
  ],
}

const GA_RAN: ProductPricingInfo = {
  id: 103,
  name: 'Gà rán giòn',
  base_price: 50000,
  is_available: true,
  is_active: true,
}

const GROUP_SIZE_GA: VariantGroupInfo = {
  id: 2,
  name: 'Khẩu phần',
  min_select: 1,
  max_select: 1,
  choices: [
    { id: 21, group_id: 2, name: 'Vừa (2 miếng)', price_delta: 0, is_default: true, is_available: true },
    { id: 22, group_id: 2, name: 'Lớn (4 miếng)', price_delta: 35000, is_default: false, is_available: true },
  ],
}

const GROUP_SOT_GA: VariantGroupInfo = {
  id: 3,
  name: 'Vị sốt',
  min_select: 1,
  max_select: 1,
  choices: [
    { id: 31, group_id: 3, name: 'Sốt cay nồng', price_delta: 5000, is_default: false, is_available: true },
    { id: 32, group_id: 3, name: 'Sốt bơ tỏi', price_delta: 5000, is_default: false, is_available: true },
  ],
}

const GA_MIX_SOT: ProductPricingInfo = {
  id: 104,
  name: 'Gà mix 3 vị sốt',
  base_price: 99000,
  is_available: true,
  is_active: true,
}

const GROUP_CHON_3_SOT: VariantGroupInfo = {
  id: 4,
  name: 'Chọn 3 vị sốt',
  min_select: 3,
  max_select: 3,
  choices: [
    { id: 41, group_id: 4, name: 'Sốt tiêu đen', price_delta: 0, is_default: false, is_available: true },
    { id: 42, group_id: 4, name: 'Sốt phô mai', price_delta: 0, is_default: false, is_available: true },
    { id: 43, group_id: 4, name: 'Sốt me chua ngọt', price_delta: 0, is_default: false, is_available: true },
    { id: 44, group_id: 4, name: 'Sốt BBQ', price_delta: 0, is_default: false, is_available: true },
  ],
}

describe('H-03: Bộ test kiểm giá theo mục 2.1 của đặc tả', () => {
  // Ca 1: Món đơn giản không variant, số lượng = 1
  it('Ca 1: Món đơn giản không variant, qty = 1 -> đơn giá và thành tiền bằng base_price', () => {
    const res = resolveCartLine({
      product: CHA_GIO,
      quantity: 1,
    })
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.line.unitPrice).toBe(35000)
      expect(res.line.lineTotal).toBe(35000)
      expect(res.line.selectedChoices).toHaveLength(0)
    }
  })

  // Ca 2: Món đơn giản số lượng nhiều (> 1)
  it('Ca 2: Món đơn giản không variant, qty = 3 -> thành tiền = base_price * 3', () => {
    const res = resolveCartLine({
      product: CHA_GIO,
      quantity: 3,
    })
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.line.unitPrice).toBe(35000)
      expect(res.line.lineTotal).toBe(105000)
    }
  })

  // Ca 3: Món có 1 nhóm variant, chọn lựa chọn có price_delta > 0
  it('Ca 3: Món có variant Size L (+10.000đ), qty = 2 -> đơn giá = 35.000đ, thành tiền = 70.000đ', () => {
    const res = resolveCartLine({
      product: TRA_SUA,
      groups: [GROUP_SIZE_TRA_SUA],
      selectedChoiceIds: [12], // Size L
      quantity: 2,
    })
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.line.unitPrice).toBe(35000) // 25.000 + 10.000
      expect(res.line.lineTotal).toBe(70000)
      expect(res.line.selectedChoices[0]?.name).toBe('Size L')
    }
  })

  // Ca 4: Món có nhiều nhóm variant, cộng dồn price_delta
  it('Ca 4: Món có 2 nhóm variant (Khẩu phần Lớn +35k, Sốt cay +5k), qty = 1 -> đơn giá = 90.000đ', () => {
    const res = resolveCartLine({
      product: GA_RAN,
      groups: [GROUP_SIZE_GA, GROUP_SOT_GA],
      selectedChoiceIds: [22, 31], // Lớn + Sốt cay
      quantity: 1,
    })
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.line.unitPrice).toBe(90000) // 50.000 + 35.000 + 5.000
      expect(res.line.lineTotal).toBe(90000)
      expect(res.line.selectedChoices).toHaveLength(2)
    }
  })

  // Ca 5 (T-01): Nhóm có is_default, khách không chọn -> tự động dùng mặc định và lưu snapshot
  it('Ca 5 (T-01): Nhóm variant có mặc định, không truyền lựa chọn -> tự động chọn mặc định', () => {
    const res = resolveCartLine({
      product: TRA_SUA,
      groups: [GROUP_SIZE_TRA_SUA],
      selectedChoiceIds: [], // Không chọn
      quantity: 1,
    })
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.line.unitPrice).toBe(25000) // Mặc định là Size M (+0đ)
      expect(res.line.lineTotal).toBe(25000)
      expect(res.line.selectedChoices).toHaveLength(1)
      expect(res.line.selectedChoices[0]?.name).toBe('Size M')
      expect(res.line.selectedChoices[0]?.is_default).toBe(true)
    }
  })

  // Ca 6 (T-02): Nhóm bắt buộc chọn 3 trong 4 sốt (min=3, max=3, delta=0)
  it('Ca 6 (T-02): Nhóm chọn 3 trong 4 sốt -> chọn đủ 3 thì thành công, chọn 2 hoặc 4 báo CHOICE_INVALID', () => {
    // 6a: Chọn đủ 3 sốt
    const validRes = resolveCartLine({
      product: GA_MIX_SOT,
      groups: [GROUP_CHON_3_SOT],
      selectedChoiceIds: [41, 42, 43], // 3 sốt
      quantity: 1,
    })
    expect(validRes.success).toBe(true)
    if (validRes.success) {
      expect(validRes.line.unitPrice).toBe(99000)
      expect(validRes.line.lineTotal).toBe(99000)
      expect(validRes.line.selectedChoices).toHaveLength(3)
    }

    // 6b: Chọn thiếu (2 sốt) -> lỗi CHOICE_INVALID
    const underRes = resolveCartLine({
      product: GA_MIX_SOT,
      groups: [GROUP_CHON_3_SOT],
      selectedChoiceIds: [41, 42],
      quantity: 1,
    })
    expect(underRes.success).toBe(false)
    if (!underRes.success) {
      expect(underRes.error).toBe('CHOICE_INVALID')
    }

    // 6c: Chọn thừa (4 sốt) -> lỗi CHOICE_INVALID
    const overRes = resolveCartLine({
      product: GA_MIX_SOT,
      groups: [GROUP_CHON_3_SOT],
      selectedChoiceIds: [41, 42, 43, 44],
      quantity: 1,
    })
    expect(overRes.success).toBe(false)
    if (!overRes.success) {
      expect(overRes.error).toBe('CHOICE_INVALID')
    }
  })

  // Ca 7: Biến thể hoặc món không khả dụng (is_available = false hoặc is_active = false)
  it('Ca 7: Biến thể hết hàng trả CHOICE_INVALID; món hết/ẩn trả ITEM_UNAVAILABLE', () => {
    // 7a: Chọn biến thể hết hàng (Size Khổng Lồ id 13)
    const choiceUnavailableRes = resolveCartLine({
      product: TRA_SUA,
      groups: [GROUP_SIZE_TRA_SUA],
      selectedChoiceIds: [13],
      quantity: 1,
    })
    expect(choiceUnavailableRes.success).toBe(false)
    if (!choiceUnavailableRes.success) {
      expect(choiceUnavailableRes.error).toBe('CHOICE_INVALID')
    }

    // 7b: Món hết hàng (is_available = false)
    const itemSoldOutRes = resolveCartLine({
      product: { ...CHA_GIO, is_available: false },
      quantity: 1,
    })
    expect(itemSoldOutRes.success).toBe(false)
    if (!itemSoldOutRes.success) {
      expect(itemSoldOutRes.error).toBe('ITEM_UNAVAILABLE')
    }

    // 7c: Món bị ẩn (is_active = false)
    const itemInactiveRes = resolveCartLine({
      product: { ...CHA_GIO, is_active: false },
      quantity: 1,
    })
    expect(itemInactiveRes.success).toBe(false)
    if (!itemInactiveRes.success) {
      expect(itemInactiveRes.error).toBe('ITEM_UNAVAILABLE')
    }
  })

  // Ca 8: PRICE_CHANGED khi expected_total lệch với giá server tính
  it('Ca 8: Client gửi expected_total lệch so với tổng tính được -> isPriceMatched trả false (PRICE_CHANGED)', () => {
    const actualTotal = 90000

    // Khớp giá
    expect(isPriceMatched(actualTotal, 90000)).toBe(true)

    // Khách không truyền expected_total (vẫn chấp nhận)
    expect(isPriceMatched(actualTotal, null)).toBe(true)
    expect(isPriceMatched(actualTotal, undefined)).toBe(true)

    // Lệch giá (ví dụ giá vừa tăng lên 90k nhưng client vẫn nghĩ 85k)
    expect(isPriceMatched(actualTotal, 85000)).toBe(false)
    expect(isPriceMatched(actualTotal, 95000)).toBe(false)
  })

  // Ca 9 (T-11): Đơn nhiều món hỗn hợp -> subtotal bằng đúng tổng các line_total
  it('Ca 9 (T-11): Đơn nhiều món hỗn hợp -> subtotal bằng tổng chính xác từng dòng', () => {
    // Dòng 1: 3 Chả giò = 105.000đ
    const line1 = resolveCartLine({ product: CHA_GIO, quantity: 3 })
    // Dòng 2: 2 Trà sữa size L = 2 * 35.000đ = 70.000đ
    const line2 = resolveCartLine({
      product: TRA_SUA,
      groups: [GROUP_SIZE_TRA_SUA],
      selectedChoiceIds: [12],
      quantity: 2,
    })
    // Dòng 3: 1 Gà mix 3 sốt = 99.000đ
    const line3 = resolveCartLine({
      product: GA_MIX_SOT,
      groups: [GROUP_CHON_3_SOT],
      selectedChoiceIds: [41, 42, 43],
      quantity: 1,
    })

    expect(line1.success && line2.success && line3.success).toBe(true)

    if (line1.success && line2.success && line3.success) {
      const subtotal = calculateSubtotal([line1.line, line2.line, line3.line])
      // 105.000 + 70.000 + 99.000 = 274.000đ
      expect(subtotal).toBe(274000)
    }
  })

  // Ca 10: Tổng đơn gồm subtotal + phí ship + điều chỉnh giá admin
  it('Ca 10: Tổng đơn = subtotal + delivery_fee + adjustment_amount', () => {
    const subtotal = 274000

    // 10a: Không ship, không điều chỉnh (pickup_now)
    expect(calculateTotal(subtotal, 0, 0)).toBe(274000)

    // 10b: Có phí ship 20.000đ do admin báo
    expect(calculateTotal(subtotal, 20000, 0)).toBe(294000)

    // 10c: Có phí ship 20.000đ và giảm giá khuyến mãi -15.000đ do admin điều chỉnh (R-13)
    expect(calculateTotal(subtotal, 20000, -15000)).toBe(279000)

    // 10d: Điều chỉnh giảm vượt tổng tiền -> không để âm tiền (Math.max(0, ...))
    expect(calculateTotal(50000, 0, -60000)).toBe(0)
  })

  // Ca 11: Nhóm variant bắt buộc không có default mà khách không chọn -> CHOICE_INVALID
  it('Ca 11: Nhóm bắt buộc (min_select = 1) không có default, khách không chọn -> CHOICE_INVALID', () => {
    // Sốt gà không có is_default
    const res = resolveCartLine({
      product: GA_RAN,
      groups: [GROUP_SOT_GA],
      selectedChoiceIds: [],
      quantity: 1,
    })
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toBe('CHOICE_INVALID')
    }
  })

  // Ca 12: Số lượng không hợp lệ (<= 0)
  it('Ca 12: Số lượng món <= 0 -> CHOICE_INVALID', () => {
    const resZero = resolveCartLine({ product: CHA_GIO, quantity: 0 })
    expect(resZero.success).toBe(false)

    const resNegative = resolveCartLine({ product: CHA_GIO, quantity: -2 })
    expect(resNegative.success).toBe(false)
  })

  // Ca 13–15: Giá cuối và nhập theo giá cuối (FR-37)
  it('Ca 13: Giá cuối = giá gốc + phụ thu', () => {
    expect(choiceFinalPrice(30000, 0)).toBe(30000)
    expect(choiceFinalPrice(30000, 5000)).toBe(35000)
    expect(choiceFinalPrice(30000, -40000)).toBe(0)
  })

  it('Ca 14: Nhập giá cuối đổi ra phụ thu đúng', () => {
    expect(deltaFromFinalPrice(30000, 35000)).toBe(5000)
    expect(deltaFromFinalPrice(30000, 30000)).toBe(0)
  })

  it('Ca 15: Giá cuối thấp hơn giá gốc hoặc không hợp lệ -> null (schema chặn phụ thu âm)', () => {
    expect(deltaFromFinalPrice(30000, 25000)).toBeNull()
    expect(deltaFromFinalPrice(30000, -1)).toBeNull()
    expect(deltaFromFinalPrice(30000, 12.5)).toBeNull()
  })
})
