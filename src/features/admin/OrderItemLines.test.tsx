import { describe, expect, it } from 'vitest'
import { variantSummary } from './OrderItemLines'
import type { OrderItemWithVariants } from '@/data/orders'

function item(over: Partial<OrderItemWithVariants> = {}): OrderItemWithVariants {
  return {
    id: 1,
    order_id: 1,
    parent_item_id: null,
    product_id: 10,
    product_name: 'Cơm gà',
    unit: 'phần',
    base_price: 30000,
    unit_price: 35000,
    quantity: 1,
    note: null,
    selection_key: '',
    line_total: 35000,
    is_made: false,
    variants: [],
    toppings: [],
    ...over,
  }
}

describe('variantSummary', () => {
  it('nối tên lựa chọn bằng dấu chấm giữa', () => {
    const row = item({
      variants: [
        { id: 1, order_item_id: 1, choice_id: 5, group_name: 'Size', choice_name: 'L', price_delta: 5000 },
        { id: 2, order_item_id: 1, choice_id: 9, group_name: 'Sốt', choice_name: 'Cay', price_delta: 0 },
      ],
    })
    expect(variantSummary(row)).toBe('L · Cay')
  })

  it('món không có lựa chọn trả chuỗi rỗng', () => {
    expect(variantSummary(item())).toBe('')
  })
})
