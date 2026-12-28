import { describe, expect, it } from 'vitest'
import {
  lineBaseUnitPrice,
  lineToppingsTotal,
  lineTotal,
  lineUnitPrice,
  type CartLine,
} from './cartModel'

function line(overrides: Partial<CartLine> = {}): CartLine {
  return {
    key: 'k1',
    productId: 1,
    name: 'Cơm gà nướng',
    unit: 'phần',
    imageUrl: null,
    basePrice: 45000,
    choices: [],
    quantity: 1,
    note: '',
    ...overrides,
  }
}

describe('cartModel — giá dòng có topping (BR-01)', () => {
  it('qty 1: thành tiền = gốc + biến thể + topping', () => {
    const l = line({
      choices: [
        { id: 2, name: 'M', priceDelta: 20000, kind: 'variant' },
        { id: 4, name: 'Phô mai', priceDelta: 15000, kind: 'topping', quantity: 1 },
      ],
    })
    expect(lineBaseUnitPrice(l)).toBe(65000)
    expect(lineToppingsTotal(l)).toBe(15000)
    expect(lineUnitPrice(l)).toBe(80000)
    expect(lineTotal(l)).toBe(80000)
  })

  it('qty 2 + 1 topping: topping KHÔNG nhân theo số lượng món (khớp place_order)', () => {
    const l = line({
      quantity: 2,
      choices: [
        { id: 2, name: 'M', priceDelta: 20000, kind: 'variant' },
        { id: 4, name: 'Phô mai', priceDelta: 15000, kind: 'topping', quantity: 1 },
      ],
    })
    expect(lineUnitPrice(l)).toBe(80000)
    expect(lineTotal(l)).toBe(145000)
  })

  it('topping quantity 2: nhân theo số lượng topping, không theo số lượng món', () => {
    const l = line({
      quantity: 3,
      choices: [{ id: 4, name: 'Phô mai', priceDelta: 15000, kind: 'topping', quantity: 2 }],
    })
    expect(lineToppingsTotal(l)).toBe(30000)
    expect(lineTotal(l)).toBe(45000 * 3 + 30000)
  })
})
