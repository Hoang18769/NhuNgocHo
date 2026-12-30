import { describe, expect, it } from 'vitest'
import type { OrderDetail, OrderItemWithVariants } from '@/data/orders'
import { billFileName, buildBill, formatSignedVnd } from './bill'

function item(partial: Partial<OrderItemWithVariants> & { id: number; product_name: string }): OrderItemWithVariants {
  return {
    order_id: 1,
    parent_item_id: null,
    product_id: 1,
    unit: 'phần',
    base_price: 0,
    unit_price: 0,
    quantity: 1,
    note: null,
    selection_key: '',
    line_total: 0,
    is_done: false,
    created_at: '2026-12-30T01:00:00Z',
    variants: [],
    toppings: [],
    ...partial,
  } as OrderItemWithVariants
}

function makeOrder(overrides: Partial<OrderDetail> = {}): OrderDetail {
  return {
    id: 42,
    public_id: '00000000-0000-0000-0000-000000000042',
    code: '2512-005',
    customer_id: null,
    type: 'delivery',
    status: 'new',
    request_reasons: [],
    needs_attention: true,
    attention_reason: 'KHONG DUOC IN',
    contact_name: 'Khách Giả',
    contact_phone: '0900000009',
    created_at: '2026-12-30T01:30:00Z',
    scheduled_for: null,
    estimated_ready_at: '2026-12-30T02:00:00Z',
    ready_at: null,
    payment_method: 'transfer',
    payment_status: 'claimed',
    payment_claimed_at: null,
    payment_confirmed_at: null,
    delivery_recipient_name: 'Người Nhận',
    delivery_recipient_phone: '0900000008',
    delivery_address: '12 Đường Giả',
    delivery_lat: null,
    delivery_lng: null,
    distance_km: 2,
    address_id: 1,
    address_locate_note: 'Cổng xanh',
    adjustments: [],
    items: [],
    subtotal: 0,
    delivery_fee: 10000,
    adjustment_amount: 0,
    adjustment_note: null,
    total: 10000,
    note: 'Ít đá',
    internal_note: 'GHI CHU NOI BO KHONG DUOC IN',
    cancel_requested_at: null,
    cancel_request_late: false,
    cancel_request_reason: null,
    printed_at: null,
    ...overrides,
  } as unknown as OrderDetail
}

describe('buildBill (FR-51)', () => {
  it('gộp lựa chọn, topping, ghi chú món và cộng thành tiền topping vào dòng món', () => {
    const parent = item({
      id: 10,
      product_name: 'Cơm gà',
      quantity: 2,
      unit_price: 45000,
      line_total: 90000,
      variants: [
        { id: 1, order_item_id: 10, choice_id: 1, group_name: 'Size', choice_name: 'Lớn', price_delta: 5000 },
      ] as OrderItemWithVariants['variants'],
      note: 'Không hành',
      toppings: [
        item({ id: 11, parent_item_id: 10, product_name: 'Trứng chiên', quantity: 1, line_total: 10000 }),
        item({ id: 12, parent_item_id: 10, product_name: 'Phô mai', quantity: 2, line_total: 30000, note: 'Tan chảy' }),
      ],
    })
    const bill = buildBill(makeOrder({ items: [parent], subtotal: 130000, total: 140000 }))
    expect(bill.items).toEqual([
      {
        qty: 2,
        name: 'Cơm gà',
        detail: 'Lớn · + Trứng chiên · + Phô mai x2 (Tan chảy) · Ghi chú: Không hành',
        amount: 130000,
      },
    ])
  })

  it('có đủ thông tin khách, giao hàng, loại/giờ nhận và thanh toán', () => {
    const bill = buildBill(makeOrder())
    expect(bill.code).toBe('2512-005')
    expect(bill.typeLabel).toBe('Giao đi')
    expect(bill.createdAt).toMatch(/30\/12\/2026/)
    expect(bill.timeLabel).toMatch(/Giao \d{2}:\d{2}/)
    expect(bill.customerName).toBe('Khách Giả')
    expect(bill.customerPhone).toBe('0900000009')
    expect(bill.deliveryRecipient).toBe('Người Nhận · 0900000008')
    expect(bill.deliveryAddress).toBe('12 Đường Giả')
    expect(bill.locateNote).toBe('Cổng xanh')
    expect(bill.payment).toBe('Chuyển khoản · Khách báo đã chuyển')
    expect(bill.note).toBe('Ít đá')
  })

  it('KHÔNG đưa ghi chú nội bộ và cờ cần chú ý vào hoá đơn', () => {
    const bill = buildBill(makeOrder())
    const serialized = JSON.stringify(bill)
    expect(serialized).not.toContain('KHONG DUOC IN')
    expect(serialized).not.toContain('GHI CHU NOI BO')
  })

  it('dùng từng dòng phụ thu/giảm giá; đơn cũ fallback về adjustment_amount + note', () => {
    const withRows = buildBill(
      makeOrder({
        adjustments: [
          { id: 1, order_id: 42, label: 'giảm giá', amount: -5000, sort_order: 1, created_at: '' },
          { id: 2, order_id: 42, label: 'thêm trà', amount: 5000, sort_order: 2, created_at: '' },
        ],
      }),
    )
    expect(withRows.adjustments).toEqual([
      { label: 'giảm giá', amount: -5000 },
      { label: 'thêm trà', amount: 5000 },
    ])

    const legacy = buildBill(makeOrder({ adjustment_amount: -3000, adjustment_note: 'bớt giá' }))
    expect(legacy.adjustments).toEqual([{ label: 'bớt giá', amount: -3000 }])

    const noAdjustment = buildBill(makeOrder({ adjustment_amount: 0, adjustments: [] }))
    expect(noAdjustment.adjustments).toEqual([])
  })

  it('phí ship: hiện cho đơn giao (kể cả 0đ) và đơn có phí; ẩn với đơn tại quán không phí', () => {
    expect(buildBill(makeOrder({ delivery_fee: 0, type: 'delivery' })).deliveryFee).toBe(0)
    expect(buildBill(makeOrder({ type: 'pickup_now', delivery_fee: 10000 })).deliveryFee).toBe(10000)
    const dineIn = buildBill(makeOrder({ type: 'dine_in', delivery_fee: 0, delivery_address: null }))
    expect(dineIn.deliveryFee).toBeNull()
    expect(dineIn.deliveryAddress).toBe('')
    expect(dineIn.deliveryRecipient).toBe('')
    expect(dineIn.locateNote).toBe('')
  })

  it('giờ đặt và loại đơn: hẹn giờ, lấy ngay, tại quán', () => {
    const scheduled = buildBill(
      makeOrder({ type: 'pickup_scheduled', scheduled_for: '2026-12-30T03:00:00Z' }),
    )
    expect(scheduled.timeLabel).toMatch(/^Hẹn 10:00$/)
    const pickup = buildBill(makeOrder({ type: 'pickup_now' }))
    expect(pickup.timeLabel).toMatch(/^Nhận \d{2}:\d{2}$/)
    const dineIn = buildBill(makeOrder({ type: 'dine_in' }))
    expect(dineIn.typeLabel).toBe('Tại quán')
  })
})

describe('formatSignedVnd / billFileName', () => {
  it('dấu cộng/trừ và định dạng tiền', () => {
    expect(formatSignedVnd(-5000)).toBe('−5.000đ')
    expect(formatSignedVnd(5000)).toBe('+5.000đ')
    expect(formatSignedVnd(0)).toBe('+0đ')
  })

  it('tên tệp an toàn theo mã đơn', () => {
    expect(billFileName('2512-005')).toBe('hoa-don-2512-005.png')
    expect(billFileName('a/b c')).toBe('hoa-don-a-b-c.png')
    expect(billFileName('   ')).toBe('hoa-don-don.png')
  })
})
