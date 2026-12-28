import { describe, expect, it } from 'vitest'
import type { Product, ToppingSuggestion, VariantChoice, VariantGroup } from '@/data/menu'
import {
  addProductLine,
  availableProducts,
  buildAdminOrderInput,
  createQuickLine,
  defaultChoiceIds,
  effectiveGroups,
  evaluateAdjustments,
  lineChoiceErrors,
  lineOptionSummary,
  lineSignature,
  MAX_ADJUSTMENTS,
  parseSignedVndInput,
  pinnedProducts,
  quickLineTotal,
  quickLineUnitPrice,
  quickOrderSubtotal,
  recommendProducts,
  toggleLineChoice,
  toggleLineTopping,
  toppingsForProduct,
} from './orderEntryModel'
import type { QuickAdjustmentRow, QuickOrderMenu } from './orderEntryModel'

function product(
  partial: Partial<Product> & Pick<Product, 'id' | 'name' | 'base_price'>,
): Product {
  return {
    category_id: 1,
    created_at: '2026-12-26T00:00:00Z',
    description: null,
    image_url: null,
    is_active: true,
    is_available: true,
    is_featured: false,
    sort_order: 0,
    unit: 'phần',
    updated_at: '2026-12-26T00:00:00Z',
    ...partial,
  }
}

function group(
  partial: Partial<VariantGroup> & Pick<VariantGroup, 'id' | 'name'>,
): VariantGroup {
  return {
    category_id: null,
    product_id: null,
    min_select: 1,
    max_select: 1,
    sort_order: 0,
    ...partial,
  }
}

function choice(
  partial: Partial<VariantChoice> & Pick<VariantChoice, 'id' | 'group_id' | 'name'>,
): VariantChoice {
  return {
    is_available: true,
    is_default: false,
    price_delta: 0,
    sort_order: 0,
    ...partial,
  }
}

function suggestion(productId: number, toppingId: number, sortOrder = 0): ToppingSuggestion {
  return { product_id: productId, topping_id: toppingId, sort_order: sortOrder }
}

const MENU: QuickOrderMenu = {
  products: [
    product({
      id: 1,
      name: 'Cơm gà Hải Nam',
      description: 'Cơm gà xé sốt tiêu',
      base_price: 45000,
      category_id: 1,
    }),
    product({
      id: 2,
      name: 'Trà đào cam sả',
      description: 'Trà trái cây mát lạnh',
      base_price: 35000,
      category_id: 1,
    }),
    product({
      id: 3,
      name: 'Mì cay',
      description: 'Mì cay Hàn Quốc',
      base_price: 50000,
      category_id: 1,
      is_available: false,
    }),
    product({
      id: 4,
      name: 'Trứng ốp la',
      base_price: 10000,
      category_id: 2,
    }),
    product({
      id: 5,
      name: 'Xúc xích',
      base_price: 15000,
      category_id: 2,
      is_active: false,
    }),
  ],
  variantGroups: [
    group({ id: 1, name: 'Size', product_id: 1, min_select: 1, max_select: 1, sort_order: 0 }),
    group({ id: 3, name: 'Chế biến', product_id: 1, min_select: 1, max_select: 1, sort_order: 1 }),
    group({ id: 2, name: 'Đá', category_id: 1, min_select: 0, max_select: 2, sort_order: 2 }),
    group({ id: 4, name: 'Chế biến', category_id: 1, min_select: 1, max_select: 1, sort_order: 1 }),
  ],
  variantChoices: [
    choice({ id: 1, group_id: 1, name: 'S', is_default: true, sort_order: 0 }),
    choice({ id: 2, group_id: 1, name: 'M', price_delta: 20000, sort_order: 1 }),
    choice({ id: 6, group_id: 3, name: 'Thường', is_default: true }),
    choice({ id: 3, group_id: 2, name: 'Ít đá', sort_order: 0 }),
    choice({ id: 4, group_id: 2, name: 'Không đá', sort_order: 1 }),
    choice({ id: 5, group_id: 2, name: 'Nhiều đá', price_delta: 5000, sort_order: 2 }),
    choice({ id: 7, group_id: 4, name: 'Chiên', price_delta: 5000, is_default: true }),
    choice({ id: 8, group_id: 4, name: 'Hấp', is_available: false }),
  ],
  toppingSuggestions: [suggestion(1, 4, 0), suggestion(1, 5, 1), suggestion(1, 4, 2), suggestion(2, 4, 0)],
}

describe('orderEntryModel — tìm và gợi ý món (FR-50)', () => {
  it('chỉ lấy món đang bán được (bật và còn hàng)', () => {
    expect(availableProducts(MENU).map((item) => item.id)).toEqual([1, 2, 4])
  })

  it('gợi ý không dấu theo tên hoặc mô tả, bỏ món hết hàng', () => {
    expect(recommendProducts(MENU, 'com ga').map((item) => item.name)).toEqual([
      'Cơm gà Hải Nam',
    ])
    expect(recommendProducts(MENU, 'tra dao').map((item) => item.name)).toEqual([
      'Trà đào cam sả',
    ])
    expect(recommendProducts(MENU, 'trai cay').map((item) => item.name)).toEqual([
      'Trà đào cam sả',
    ])
    expect(recommendProducts(MENU, 'mi cay')).toEqual([])
    expect(recommendProducts(MENU, 'khong co').length).toBe(0)
  })

  it('truy vấn rỗng trả về mọi món đang bán được', () => {
    expect(recommendProducts(MENU, '').map((item) => item.id)).toEqual([1, 2, 4])
  })
})

describe('orderEntryModel — nhóm lựa chọn và mặc định (FR-37a, FR-50)', () => {
  it('món có nhóm riêng trùng tên thì nhóm riêng thay nhóm chung danh mục', () => {
    const groups = effectiveGroups(MENU, 1)
    expect(groups.map((item) => item.group.name)).toEqual(['Size', 'Chế biến', 'Đá'])
    expect(groups[1]?.choices.map((item) => item.name)).toEqual(['Thường'])
    expect(defaultChoiceIds(groups)).toEqual([1, 6])
  })

  it('món không có nhóm riêng nhận nhóm chung của danh mục và bỏ lựa chọn hết', () => {
    const groups = effectiveGroups(MENU, 2)
    // Nhóm chung sắp theo sort_order: “Chế biến” (1) trước “Đá” (2).
    expect(groups.map((item) => item.group.name)).toEqual(['Chế biến', 'Đá'])
    expect(groups[0]?.choices.map((item) => item.name)).toEqual(['Chiên'])
    expect(groups[1]?.choices.map((item) => item.name)).toEqual([
      'Ít đá',
      'Không đá',
      'Nhiều đá',
    ])
    expect(defaultChoiceIds(groups)).toEqual([7])
  })

  it('tạo dòng mới chọn sẵn mặc định, số lượng 1, không topping', () => {
    const line = createQuickLine(MENU, MENU.products[0]!, 'line-1')
    expect(line.choiceIds).toEqual([1, 6])
    expect(line.quantity).toBe(1)
    expect(line.toppings).toEqual([])
    expect(line.note).toBe('')
  })

  it('chọn một lựa chọn thay lựa chọn cũ khi max_select = 1', () => {
    const line = createQuickLine(MENU, MENU.products[0]!, 'line-1')
    expect(toggleLineChoice(MENU, line, 1, 2)).toEqual([6, 2])
    // Nhóm bắt buộc 1 lựa chọn: bấm lại lựa chọn đang chọn vẫn giữ.
    expect(toggleLineChoice(MENU, { ...line, choiceIds: [2, 6] }, 1, 2)).toEqual([6, 2])
  })

  it('nhóm chọn nhiều tôn trọng max_select và bỏ chọn được', () => {
    const line = createQuickLine(MENU, MENU.products[0]!, 'line-1')
    expect(toggleLineChoice(MENU, line, 2, 3)).toEqual([1, 6, 3])
    expect(toggleLineChoice(MENU, { ...line, choiceIds: [1, 6, 3] }, 2, 4)).toEqual([1, 6, 3, 4])
    // Đã đủ 2 lựa chọn của nhóm Đá thì không thêm được nữa.
    expect(toggleLineChoice(MENU, { ...line, choiceIds: [1, 6, 3, 4] }, 2, 5)).toEqual([
      1, 6, 3, 4,
    ])
    expect(toggleLineChoice(MENU, { ...line, choiceIds: [1, 6, 3, 4] }, 2, 3)).toEqual([
      1, 6, 4,
    ])
  })

  it('báo lỗi rõ tên nhóm khi thiếu lựa chọn hoặc lựa chọn không hợp lệ', () => {
    const line = createQuickLine(MENU, MENU.products[0]!, 'line-1')
    expect(lineChoiceErrors(MENU, { ...line, choiceIds: [] })).toEqual([
      'Chọn Size cho Cơm gà Hải Nam',
      'Chọn Chế biến cho Cơm gà Hải Nam',
    ])
    expect(lineChoiceErrors(MENU, { ...line, choiceIds: [1, 6, 999] })).toEqual([
      'Lựa chọn của Cơm gà Hải Nam không còn hợp lệ',
    ])
    expect(lineChoiceErrors(MENU, line)).toEqual([])
  })
})

describe('orderEntryModel — topping và giá (FR-50, BR-01)', () => {
  it('topping gợi ý chỉ lấy topping đang bán được và không trùng', () => {
    expect(toppingsForProduct(MENU, 1).map((item) => item.id)).toEqual([4])
    expect(toppingsForProduct(MENU, 2).map((item) => item.id)).toEqual([4])
    expect(toppingsForProduct(MENU, 4)).toEqual([])
  })

  it('bật/tắt topping và tính thành tiền dòng giống place_order', () => {
    const base = createQuickLine(MENU, MENU.products[0]!, 'line-1')
    const withTopping = toggleLineTopping(base, MENU.products[3]!)
    expect(withTopping.toppings.map((item) => item.productId)).toEqual([4])
    expect(toggleLineTopping(withTopping, MENU.products[3]!).toppings).toEqual([])

    const line = { ...withTopping, quantity: 2, choiceIds: [2, 6] }
    // (45.000 + 20.000) × 2 + 10.000 topping (tính một lần) = 140.000
    expect(quickLineUnitPrice(MENU, line)).toBe(65000)
    expect(quickLineTotal(MENU, line)).toBe(140000)
  })

  it('tóm tắt dòng chỉ gồm lựa chọn/topping đã chọn và ghi chú, không gồm lựa chọn bỏ trống', () => {
    const base = createQuickLine(MENU, MENU.products[0]!, 'line-1')
    expect(lineOptionSummary(MENU, base)).toBe('S · Thường')
    const picked = {
      ...toggleLineTopping({ ...base, choiceIds: [2, 6], note: ' ít cay ' }, MENU.products[3]!),
      quantity: 1,
    }
    expect(lineOptionSummary(MENU, picked)).toBe('M · Thường · +Trứng ốp la · ít cay')
  })

  it('tổng đơn cộng các dòng', () => {
    const line1 = createQuickLine(MENU, MENU.products[0]!, 'line-1')
    const line2 = createQuickLine(MENU, MENU.products[1]!, 'line-2')
    expect(quickOrderSubtotal(MENU, [line1, line2])).toBe(45000 + 35000 + 5000)
  })
})

describe('orderEntryModel — thêm món và gộp dòng', () => {
  it('thêm cùng món + cùng lựa chọn mặc định thì gộp số lượng', () => {
    const first = createQuickLine(MENU, MENU.products[0]!, 'line-1')
    const once = addProductLine(MENU, [], MENU.products[0]!, 'line-1')
    expect(once).toHaveLength(1)
    const twice = addProductLine(MENU, once, MENU.products[0]!, 'line-2')
    expect(twice).toHaveLength(1)
    expect(twice[0]?.key).toBe('line-1')
    expect(twice[0]?.quantity).toBe(2)
    expect(lineSignature(first)).toBe(lineSignature(twice[0]!))
  })

  it('khác lựa chọn, topping hoặc ghi chú thì tạo dòng mới', () => {
    const once = addProductLine(MENU, [], MENU.products[0]!, 'line-1')
    const differentChoice = addProductLine(
      MENU,
      once.map((line) => ({ ...line, choiceIds: [2, 6] })),
      MENU.products[0]!,
      'line-2',
    )
    expect(differentChoice).toHaveLength(2)
    expect(differentChoice[1]?.choiceIds).toEqual([1, 6])

    const withNote = addProductLine(
      MENU,
      [{ ...once[0]!, note: 'ít cay' }],
      MENU.products[0]!,
      'line-3',
    )
    expect(withNote).toHaveLength(2)
    expect(withNote[1]?.note).toBe('')
  })
})

describe('orderEntryModel — nhiều dòng phụ thu/giảm giá (BR-63, D-57, D-59)', () => {
  function row(partial: Partial<QuickAdjustmentRow> = {}): QuickAdjustmentRow {
    return { key: 'adj-1', amountText: '', label: '', ...partial }
  }

  it('đọc số tiền có dấu: âm giảm, dương cộng, bỏ dòng trống và tính tổng', () => {
    const result = evaluateAdjustments(
      [
        row({ key: 'a', amountText: '-5000', label: ' giảm giá ' }),
        row({ key: 'b', amountText: '+5.000', label: 'thêm trà' }),
        row({ key: 'c' }),
        row({ key: 'd', amountText: '10.000', label: 'phụ thu' }),
      ],
      45000,
    )
    expect(result.error).toBeNull()
    expect(result.adjustments).toEqual([
      { label: 'giảm giá', amount: -5000 },
      { label: 'thêm trà', amount: 5000 },
      { label: 'phụ thu', amount: 10000 },
    ])
    expect(result.adjustmentTotal).toBe(10000)
  })

  it('parse số có dấu: chấp nhận − (U+2212), +, dấu nghìn; từ chối nhiều dấu', () => {
    expect(parseSignedVndInput('-5000')).toBe(-5000)
    expect(parseSignedVndInput('−5.000')).toBe(-5000)
    expect(parseSignedVndInput('+10.000')).toBe(10000)
    expect(parseSignedVndInput('10.000')).toBe(10000)
    expect(parseSignedVndInput('-0')).toBe(0)
    expect(parseSignedVndInput('')).toBeNull()
    expect(parseSignedVndInput('-')).toBeNull()
    expect(parseSignedVndInput('+')).toBeNull()
    expect(parseSignedVndInput('--5000')).toBeNull()
    expect(parseSignedVndInput('5-000')).toBeNull()
    expect(parseSignedVndInput('abc')).toBeNull()
  })

  it('báo lỗi từng khoản: số tiền sai, bằng 0, thiếu nhãn, nhãn quá 80 ký tự', () => {
    expect(evaluateAdjustments([row({ amountText: 'abc', label: 'x' })], 45000).error).toMatch(
      /Số tiền phụ thu không hợp lệ/,
    )
    expect(evaluateAdjustments([row({ amountText: '0', label: 'x' })], 45000).error).toMatch(
      /Số tiền phụ thu phải khác 0/,
    )
    expect(evaluateAdjustments([row({ amountText: '5000' })], 45000).error).toMatch(
      /Nhập nhãn ngắn cho khoản phụ thu/,
    )
    expect(
      evaluateAdjustments([row({ amountText: '5000', label: 'x'.repeat(81) })], 45000).error,
    ).toMatch(/tối đa 80 ký tự/)
    expect(
      evaluateAdjustments([row({ label: 'chỉ có nhãn' })], 45000).error,
    ).toMatch(/Số tiền phụ thu không hợp lệ/)
  })

  it('khoá khi tổng đơn âm hoặc quá 20 khoản', () => {
    const negative = evaluateAdjustments(
      [row({ amountText: '-50000', label: 'giảm tay' })],
      45000,
    )
    expect(negative.error).toMatch(/Tổng đơn không được âm/)

    const tooMany = evaluateAdjustments(
      Array.from({ length: MAX_ADJUSTMENTS + 1 }, (_, index) =>
        row({ key: `adj-${index}`, amountText: '1000', label: `khoản ${index}` }),
      ),
      45000,
    )
    expect(tooMany.error).toMatch(/Tối đa 20 khoản phụ thu/)
  })

  it('Payload gửi RPC có mảng adjustments đã bỏ khoảng trắng', () => {
    const line = {
      ...createQuickLine(MENU, MENU.products[0]!, 'line-1'),
      quantity: 2,
      choiceIds: [2, 6],
      toppings: [{ productId: 4, name: 'Trứng ốp la', basePrice: 10000 }],
      note: ' ít cay ',
    }
    const payload = buildAdminOrderInput({
      lines: [line],
      note: '  gói mang về ',
      contactName: ' Bàn 5 ',
      adjustments: [
        { label: ' giảm giá ', amount: -5000 },
        { label: 'thêm trà', amount: 3000 },
      ],
      paymentMethod: 'transfer',
      paid: true,
      complete: true,
      idempotencyKey: 'admin:test-1',
    })

    expect(payload).toEqual({
      items: [
        {
          product_id: 1,
          qty: 2,
          note: 'ít cay',
          choice_ids: [2, 6],
          toppings: [{ product_id: 4, qty: 1 }],
        },
      ],
      note: 'gói mang về',
      contact_name: 'Bàn 5',
      adjustments: [
        { label: 'giảm giá', amount: -5000 },
        { label: 'thêm trà', amount: 3000 },
      ],
      payment_method: 'transfer',
      paid: true,
      complete: true,
      idempotency_key: 'admin:test-1',
    })
  })
})

describe('orderEntryModel — món nhanh đã ghim (D-58)', () => {
  it('giữ thứ tự ghim, bỏ trùng và bỏ món ẩn/hết hàng', () => {
    expect(pinnedProducts(MENU, [2, 3, 1, 2, 999, 5]).map((item) => item.id)).toEqual([2, 1])
    expect(pinnedProducts(MENU, [])).toEqual([])
  })
})

describe('orderEntryModel — payload RPC admin_create_order', () => {
  it('món không lựa chọn, không topping, không ghi chú thì bỏ các trường tuỳ chọn', () => {
    const line = createQuickLine(MENU, MENU.products[3]!, 'line-1')
    const payload = buildAdminOrderInput({
      lines: [line],
      note: '   ',
      contactName: '',
      adjustments: [],
      paymentMethod: 'cash',
      paid: false,
      complete: false,
      idempotencyKey: 'admin:test-2',
    })

    expect(payload.items).toEqual([{ product_id: 4, qty: 1 }])
    expect(payload.note).toBeNull()
    expect(payload.contact_name).toBeNull()
    expect(payload.adjustments).toEqual([])
    expect(payload.paid).toBe(false)
    expect(payload.complete).toBe(false)
  })
})
