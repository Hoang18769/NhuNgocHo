import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()

vi.mock('@/lib/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}))
vi.mock('./cache', () => ({ bumpTable: vi.fn() }))

import { toRpcItems, newIdempotencyKey, placeOrder } from './checkout'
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

describe('placeOrder — gắn guest_token cho đơn vãng lai (D-52)', () => {
  const placedRow = {
    order_id: 7,
    public_id: '11111111-1111-1111-1111-111111111111',
    code: 'A1',
    status: 'request',
    total: 30000,
    estimated_ready_at: null,
    request_reasons: null,
  }
  const baseInput = {
    type: 'pickup_now' as const,
    lines: [line()],
    paymentMethod: 'cash' as const,
    expectedTotal: 30000,
    idempotencyKey: 'idem-1',
  }

  beforeEach(() => {
    rpc.mockReset()
  })

  it('có guestToken thì gọi guest_attach_order_token sau place_order', async () => {
    rpc.mockResolvedValueOnce({ data: placedRow, error: null })
    rpc.mockResolvedValueOnce({ data: null, error: null })

    const placed = await placeOrder({ ...baseInput, guestToken: 'guest-token-123' })

    expect(placed.orderId).toBe(7)
    expect(placed.publicId).toBe(placedRow.public_id)
    expect(rpc).toHaveBeenNthCalledWith(
      1,
      'place_order',
      expect.objectContaining({ p_type: 'pickup_now', p_expected_total: 30000 }),
    )
    expect(rpc.mock.calls[0]?.[1]).not.toHaveProperty('p_guest_token')
    expect(rpc).toHaveBeenNthCalledWith(2, 'guest_attach_order_token', {
      p_public_id: placedRow.public_id,
      p_guest_token: 'guest-token-123',
    })
  })

  it('không có guestToken (khách đăng nhập) thì không gọi RPC gắn token', async () => {
    rpc.mockResolvedValueOnce({ data: placedRow, error: null })

    await placeOrder(baseInput)

    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('place_order', expect.any(Object))
  })

  it('gắn token lỗi không làm hỏng đơn đã tạo', async () => {
    rpc.mockResolvedValueOnce({ data: placedRow, error: null })
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'TOKEN_REQUIRED' } })

    await expect(placeOrder({ ...baseInput, guestToken: 'guest-token-123' })).resolves.toMatchObject({
      orderId: 7,
      code: 'A1',
    })
  })
})
