import { describe, expect, it } from 'vitest'
import { toRpcItems, newIdempotencyKey } from './checkout'
import type { CartLine } from '@/features/cartModel'

function line(overrides: Partial<CartLine> = {}): CartLine {
  return {
    key: 'k1',
    productId: 101,
    name: 'Kimbap',
    unit: 'cuộn',
    imageUrl: null,
    basePrice: 30000,
    choices: [],
    quantity: 1,
    note: '',
    ...overrides,
  }
}

describe('toRpcItems (BR-01, BR-09)', () => {
  it('món không lựa chọn: chỉ gửi product_id và qty', () => {
    expect(toRpcItems([line()])).toEqual([{ product_id: 101, qty: 1 }])
  })

  it('variant nằm trong choice_ids, topping nằm trong toppings', () => {
    const items = toRpcItems([
      line({
        choices: [
          { id: 301, name: 'L', priceDelta: 10000, kind: 'variant' },
          { id: 9001, name: 'Phô mai', priceDelta: 8000, kind: 'topping', quantity: 2 },
        ],
      }),
    ])

    expect(items[0]?.choice_ids).toEqual([301])
    expect(items[0]?.toppings).toEqual([{ product_id: 9001, qty: 2 }])
  })

  it('nhiều topping giữ đúng số lượng từng loại', () => {
    const items = toRpcItems([
      line({
        choices: [
          { id: 9001, name: 'Phô mai', priceDelta: 8000, kind: 'topping', quantity: 2 },
          { id: 9002, name: 'Chả cá', priceDelta: 5000, kind: 'topping', quantity: 1 },
        ],
      }),
    ])

    expect(items[0]?.toppings).toEqual([
      { product_id: 9001, qty: 2 },
      { product_id: 9002, qty: 1 },
    ])
  })

  it('ghi chú rỗng thì không gửi (tránh đẩy vào request vô cớ)', () => {
    expect(toRpcItems([line({ note: '   ' })])[0]).not.toHaveProperty('note')
  })

  it('ghi chú có nội dung thì gửi, đã trim', () => {
    expect(toRpcItems([line({ note: ' ít cơm ' })])[0]?.note).toBe('ít cơm')
  })

  it('số lượng món giữ nguyên', () => {
    expect(toRpcItems([line({ quantity: 3 })])[0]?.qty).toBe(3)
  })

  it('lựa chọn không có kind được coi là variant (dữ liệu cũ)', () => {
    const items = toRpcItems([
      line({ choices: [{ id: 301, name: 'L', priceDelta: 10000 }] }),
    ])
    expect(items[0]?.choice_ids).toEqual([301])
    expect(items[0]).not.toHaveProperty('toppings')
  })
})

describe('newIdempotencyKey (FR-10)', () => {
  it('mỗi lần gọi ra một khoá khác nhau', () => {
    const a = newIdempotencyKey()
    const b = newIdempotencyKey()
    expect(a).not.toBe(b)
    expect(a.length).toBeGreaterThan(10)
  })
})
