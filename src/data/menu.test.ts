import { describe, expect, it } from 'vitest'
import { groupNameKey, variantGroupsForProduct } from './menu'
import type { VariantGroup } from './menu'

function group(partial: Partial<VariantGroup> & Pick<VariantGroup, 'id' | 'name'>): VariantGroup {
  return {
    category_id: null,
    product_id: null,
    min_select: 1,
    max_select: 1,
    sort_order: 0,
    ...partial,
  }
}

describe('groupNameKey', () => {
  it('bỏ khoảng trắng hai đầu và không phân biệt hoa thường', () => {
    expect(groupNameKey('  Chế Biến ')).toBe('chế biến')
  })
})

describe('variantGroupsForProduct — FR-37a/D-47', () => {
  it('món không có nhóm riêng dùng mọi nhóm chung của đúng danh mục', () => {
    const groups = [
      group({ id: 2, name: 'Size', category_id: 1, sort_order: 1 }),
      group({ id: 1, name: 'Chế biến', category_id: 1, sort_order: 0 }),
      group({ id: 3, name: 'Đá', category_id: 2, sort_order: 0 }),
    ]

    expect(
      variantGroupsForProduct(groups, { id: 10, category_id: 1 }).map((item) => item.name),
    ).toEqual(['Chế biến', 'Size'])
  })

  it('nhóm riêng trùng tên (không phân biệt hoa thường/khoảng trắng) thay thế nhóm chung', () => {
    const groups = [
      group({ id: 1, name: 'Chế biến', category_id: 1, sort_order: 0 }),
      group({ id: 2, name: 'Size', category_id: 1, sort_order: 1 }),
      group({ id: 3, name: ' chế biến ', product_id: 10, sort_order: 0 }),
    ]

    const effective = variantGroupsForProduct(groups, { id: 10, category_id: 1 })
    expect(effective.map((item) => item.id)).toEqual([3, 2])
  })

  it('nhóm riêng khác tên đứng trước nhóm chung; mỗi loại sắp theo sort_order rồi id', () => {
    const groups = [
      group({ id: 1, name: 'Chế biến', category_id: 1, sort_order: 2 }),
      group({ id: 2, name: 'Size', category_id: 1, sort_order: 1 }),
      group({ id: 4, name: 'Topping', product_id: 10, sort_order: 1 }),
      group({ id: 3, name: 'Sốt', product_id: 10, sort_order: 0 }),
      group({ id: 5, name: 'Size', product_id: 11, sort_order: 0 }),
    ]

    expect(
      variantGroupsForProduct(groups, { id: 10, category_id: 1 }).map((item) => item.id),
    ).toEqual([3, 4, 2, 1])
  })
})
