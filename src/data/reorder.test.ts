import { describe, expect, it } from 'vitest'
import type { MenuData } from './menu'
import { buildReorderLines, type ReorderItemRow } from './reorder'

function menu(overrides: Partial<MenuData> = {}): MenuData {
  return {
    categories: [],
    products: [
      {
        id: 1,
        name: 'Cơm gà',
        unit: 'phần',
        image_url: null,
        base_price: 45_000,
        is_active: true,
      },
      {
        id: 2,
        name: 'Phô mai',
        unit: 'phần',
        image_url: null,
        base_price: 10_000,
        is_active: true,
      },
    ],
    variantGroups: [
      { id: 10, product_id: 1, name: 'Size', min_select: 1, max_select: 1, sort_order: 0 },
    ],
    variantChoices: [
      { id: 100, group_id: 10, name: 'Lớn', price_delta: 5_000, is_available: true, is_default: false, sort_order: 0 },
      { id: 101, group_id: 10, name: 'Nhỏ', price_delta: 0, is_available: false, is_default: true, sort_order: 1 },
    ],
    toppingSuggestions: [],
    ...overrides,
  } as unknown as MenuData
}

const orderRow: ReorderItemRow = {
  id: 7,
  parent_item_id: null,
  product_id: 1,
  product_name: 'Cơm gà (giá cũ 40k)',
  unit: 'phần',
  quantity: 2,
  note: 'ít cơm',
  variants: [{ choice_id: 100, group_name: 'Size', choice_name: 'Lớn' }],
}

const toppingRow: ReorderItemRow = {
  id: 8,
  parent_item_id: 7,
  product_id: 2,
  product_name: 'Phô mai',
  unit: 'phần',
  quantity: 1,
  note: null,
  variants: [],
}

describe('buildReorderLines', () => {
  it('lấy giá và tên theo menu hiện tại, không theo giá trong đơn cũ', () => {
    const { lines } = buildReorderLines([orderRow], menu())
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({
      productId: 1,
      name: 'Cơm gà',
      basePrice: 45_000,
      quantity: 2,
      note: 'ít cơm',
    })
    expect(lines[0]?.choices).toEqual([
      { id: 100, name: 'Lớn', priceDelta: 5_000, kind: 'variant' },
    ])
  })

  it('gộp topping là dòng con vào món cha, giữ số lượng và giá hiện tại', () => {
    const { lines, warnings } = buildReorderLines([orderRow, toppingRow], menu())
    expect(warnings).toEqual([])
    expect(lines[0]?.choices).toEqual([
      { id: 100, name: 'Lớn', priceDelta: 5_000, kind: 'variant' },
      { id: 2, name: 'Phô mai', priceDelta: 10_000, kind: 'topping', quantity: 1 },
    ])
  })

  it('bỏ món đã ngừng bán và báo lại cho khách', () => {
    const { lines, skipped } = buildReorderLines([orderRow], menu({ products: [] }))
    expect(lines).toEqual([])
    expect(skipped).toEqual(['Cơm gà (giá cũ 40k)'])
  })

  it('bỏ lựa chọn đã hết nhưng vẫn giữ món, kèm cảnh báo', () => {
    const { lines, warnings } = buildReorderLines(
      [{ ...orderRow, variants: [{ choice_id: 101, group_name: 'Size', choice_name: 'Nhỏ' }] }],
      menu(),
    )
    expect(lines).toHaveLength(1)
    expect(lines[0]?.choices).toEqual([])
    expect(warnings).toEqual(['Cơm gà: không còn lựa chọn “Size: Nhỏ”'])
  })

  it('tra lại lựa chọn theo tên khi choice_id trỏ sang nhóm khác', () => {
    const { lines } = buildReorderLines(
      [{ ...orderRow, variants: [{ choice_id: 102, group_name: 'Size', choice_name: 'Lớn' }] }],
      menu({
        variantGroups: [
          { id: 10, product_id: 1, name: 'Size', min_select: 1, max_select: 1, sort_order: 0 },
          { id: 11, product_id: 1, name: 'Sốt', min_select: 0, max_select: 1, sort_order: 1 },
        ],
        variantChoices: [
          { id: 100, group_id: 10, name: 'Lớn', price_delta: 5_000, is_available: true, is_default: false, sort_order: 0 },
          { id: 101, group_id: 10, name: 'Nhỏ', price_delta: 0, is_available: false, is_default: true, sort_order: 1 },
          { id: 102, group_id: 11, name: 'Sốt tiêu', price_delta: 0, is_available: true, is_default: false, sort_order: 0 },
        ],
      } as unknown as Partial<MenuData>),
    )
    expect(lines[0]?.choices).toEqual([
      { id: 100, name: 'Lớn', priceDelta: 5_000, kind: 'variant' },
    ])
  })

  it('dùng lựa chọn của nhóm chung danh mục khi món không có nhóm riêng', () => {
    const sharedMenu = menu({
      products: [
        {
          id: 1,
          category_id: 1,
          name: 'Cơm gà',
          unit: 'phần',
          image_url: null,
          base_price: 45_000,
          is_active: true,
        },
      ],
      variantGroups: [
        {
          id: 20,
          category_id: 1,
          product_id: null,
          name: 'Chế biến',
          min_select: 1,
          max_select: 1,
          sort_order: 0,
        },
      ],
      variantChoices: [
        { id: 200, group_id: 20, name: 'Thường', price_delta: 0, is_available: true, is_default: true, sort_order: 0 },
        { id: 201, group_id: 20, name: 'Chiên', price_delta: 5_000, is_available: true, is_default: false, sort_order: 1 },
      ],
    } as unknown as Partial<MenuData>)

    const { lines } = buildReorderLines(
      [
        {
          ...orderRow,
          variants: [{ choice_id: 201, group_name: 'Chế biến', choice_name: 'Chiên' }],
        },
      ],
      sharedMenu,
    )
    expect(lines[0]?.choices).toEqual([
      { id: 201, name: 'Chiên', priceDelta: 5_000, kind: 'variant' },
    ])
  })

  it('món tùy chỉnh riêng cùng tên thay nhóm chung và không nhận lựa chọn đã bỏ', () => {
    const overrideMenu = menu({
      products: [
        {
          id: 1,
          category_id: 1,
          name: 'Cơm gà',
          unit: 'phần',
          image_url: null,
          base_price: 45_000,
          is_active: true,
        },
      ],
      variantGroups: [
        {
          id: 20,
          category_id: 1,
          product_id: null,
          name: 'Chế biến',
          min_select: 1,
          max_select: 1,
          sort_order: 0,
        },
        {
          id: 21,
          category_id: null,
          product_id: 1,
          name: 'Chế biến',
          min_select: 1,
          max_select: 1,
          sort_order: 0,
        },
      ],
      variantChoices: [
        { id: 200, group_id: 20, name: 'Thường', price_delta: 0, is_available: true, is_default: true, sort_order: 0 },
        { id: 201, group_id: 20, name: 'Chiên', price_delta: 5_000, is_available: true, is_default: false, sort_order: 1 },
        { id: 202, group_id: 20, name: 'Mix(chiên + thường)', price_delta: 5_000, is_available: true, is_default: false, sort_order: 2 },
        { id: 210, group_id: 21, name: 'Thường', price_delta: 0, is_available: true, is_default: true, sort_order: 0 },
        { id: 211, group_id: 21, name: 'Chiên', price_delta: 5_000, is_available: true, is_default: false, sort_order: 1 },
      ],
    } as unknown as Partial<MenuData>)

    const { lines, warnings } = buildReorderLines(
      [
        {
          ...orderRow,
          variants: [
            { choice_id: 202, group_name: 'Chế biến', choice_name: 'Mix(chiên + thường)' },
            { choice_id: 201, group_name: 'Chế biến', choice_name: 'Chiên' },
          ],
        },
      ],
      overrideMenu,
    )
    expect(lines[0]?.choices).toEqual([
      { id: 211, name: 'Chiên', priceDelta: 5_000, kind: 'variant' },
    ])
    expect(warnings).toEqual(['Cơm gà: không còn lựa chọn “Chế biến: Mix(chiên + thường)”'])
  })
})
