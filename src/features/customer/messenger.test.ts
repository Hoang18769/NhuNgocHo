import { describe, expect, it } from 'vitest'
import { buildMessengerText } from './messenger'
import type { MessengerOrder } from './messenger'

const base: MessengerOrder = {
  code: '0812-006',
  type: 'delivery',
  deliveryAddress: '12 Nguyễn Trãi, Quận 1',
  note: null,
  subtotal: 50000,
  deliveryFee: 0,
  adjustmentAmount: 0,
  total: 50000,
  items: [],
  recipientName: 'Chị Lan',
}

describe('buildMessengerText (FR-16/BR-30)', () => {
  it('có mã đơn và loại đơn ở dòng đầu', () => {
    const text = buildMessengerText(base)
    expect(text.split('\n')[0]).toBe('Đơn 0812-006 - Giao đi')
  })

  it('liệt kê món kèm lựa chọn, topping, số lượng và giá', () => {
    const text = buildMessengerText({
      ...base,
      items: [
        {
          productName: 'Kimbap',
          quantity: 2,
          lineTotal: 70000,
          variants: ['Size: L', 'Phô mai ×2'],
          note: null,
        },
      ],
    })
    expect(text).toContain('- Kimbap ×2 (Size: L, Phô mai ×2): 70.000đ')
  })

  it('ghi chú món nằm dưới dòng món, thụt lề', () => {
    const text = buildMessengerText({
      ...base,
      items: [
        { productName: 'Mì', quantity: 1, lineTotal: 35000, variants: [], note: 'ít cay' },
      ],
    })
    expect(text).toContain('- Mì ×1: 35.000đ')
    expect(text).toContain('  Ghi chú: ít cay')
  })

  it('có ghi chú đơn riêng, tách khỏi ghi chú món', () => {
    const text = buildMessengerText({ ...base, note: 'giao trước 7h' })
    expect(text).toContain('Ghi chú đơn: giao trước 7h')
  })

  it('đơn giao có địa chỉ và người nhận', () => {
    const text = buildMessengerText(base)
    expect(text).toContain('Người nhận: Chị Lan')
    expect(text).toContain('Địa chỉ: 12 Nguyễn Trãi, Quận 1')
  })

  it('đơn lấy tại quán không có dòng địa chỉ', () => {
    const text = buildMessengerText({
      ...base,
      type: 'pickup_now',
      deliveryAddress: null,
      recipientName: null,
    })
    expect(text).not.toContain('Địa chỉ:')
    expect(text).not.toContain('Người nhận:')
    expect(text.split('\n')[0]).toBe('Đơn 0812-006 - Lấy tại quán')
  })

  it('chưa có phí thì không hiện dòng phí giao (BR-26: quán sẽ báo)', () => {
    const text = buildMessengerText(base)
    expect(text).not.toContain('Phí giao:')
  })

  it('có phí và điều chỉnh thì hiện đủ, tổng khớp', () => {
    const text = buildMessengerText({
      ...base,
      subtotal: 50000,
      deliveryFee: 15000,
      adjustmentAmount: -5000,
      total: 60000,
    })
    expect(text).toContain('Tạm tính: 50.000đ')
    expect(text).toContain('Phí giao: 15.000đ')
    expect(text).toContain('Điều chỉnh: -5.000đ')
    expect(text).toContain('Tổng: 60.000đ')
  })

  it('không lộ public_id, chỉ có mã đơn', () => {
    const text = buildMessengerText(base)
    expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/i)
  })
})
