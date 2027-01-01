import { describe, expect, it } from 'vitest'
import { orderChatContact, toOrderWithItems } from './orders'

const baseItem = {
  order_id: 1,
  product_id: 10,
  unit: 'phần',
  base_price: 30000,
  unit_price: 30000,
  quantity: 1,
  note: null,
  selection_key: '',
  is_made: false,
  line_total: 30000,
  order_item_variants: [],
}

describe('toOrderWithItems', () => {
  it('gắn topping con vào món cha và giữ lựa chọn', () => {
    const result = toOrderWithItems({
      id: 1,
      code: 'A1',
      order_items: [
        {
          ...baseItem,
          id: 100,
          parent_item_id: null,
          product_name: 'Cơm gà',
          order_item_variants: [
            { id: 7, order_item_id: 100, choice_id: 3, group_name: 'Size', choice_name: 'L', price_delta: 5000 },
          ],
        },
        {
          ...baseItem,
          id: 101,
          parent_item_id: 100,
          product_name: 'Trứng',
          quantity: 2,
          order_item_variants: [],
        },
        {
          ...baseItem,
          id: 102,
          parent_item_id: null,
          product_name: 'Kimbap',
          order_item_variants: [],
        },
      ],
    })

    expect(result.items).toHaveLength(2)
    expect(result.items.map((row) => row.product_name)).toEqual(['Cơm gà', 'Kimbap'])
    const [first, second] = result.items
    expect(first?.variants).toHaveLength(1)
    expect(first?.variants[0]?.choice_name).toBe('L')
    expect(first?.toppings.map((row) => row.product_name)).toEqual(['Trứng'])
    expect(first?.toppings[0]?.quantity).toBe(2)
    expect(second?.toppings).toEqual([])
  })

  it('topping không bị tính thành món riêng', () => {
    const result = toOrderWithItems({
      id: 2,
      order_items: [
        { ...baseItem, id: 200, parent_item_id: null, product_name: 'Cơm' },
        { ...baseItem, id: 201, parent_item_id: 200, product_name: 'Kim chi' },
      ],
    })
    expect(result.items).toHaveLength(1)
    expect(result.items[0]?.toppings).toHaveLength(1)
  })

  it('đơn không có món trả mảng rỗng, không nổ', () => {
    const result = toOrderWithItems({ id: 3, order_items: null })
    expect(result.items).toEqual([])
  })
})

describe('orderChatContact', () => {
  it('ưu tiên khách có tài khoản', () => {
    expect(orderChatContact({ customer_id: 12, guest_token: null })).toEqual({
      kind: 'customer',
      customerId: 12,
    })
  })

  it('dùng guest_token đã cắt khoảng trắng cho khách vãng lai', () => {
    expect(orderChatContact({ customer_id: null, guest_token: '  guest-token-123  ' })).toEqual({
      kind: 'guest',
      guestToken: 'guest-token-123',
    })
  })

  it('đơn không có khách hay mã vãng lai trả null', () => {
    expect(orderChatContact({ customer_id: null, guest_token: null })).toBeNull()
    expect(orderChatContact({ customer_id: null, guest_token: '   ' })).toBeNull()
  })
})
