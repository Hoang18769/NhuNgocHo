import { describe, expect, it } from 'vitest'
import { DEFAULT_BILL_TEMPLATE, type BillTemplate } from '@/lib/billTemplate'
import type { BillDoc } from './bill'
import { BILL_METRICS, layoutBill, wrapText, type TextMeasurer } from './billCanvas'

const measure: TextMeasurer = (text, font) => {
  const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 14)
  return text.length * size * 0.55
}

const DOC: BillDoc = {
  code: '2512-005',
  typeLabel: 'Giao đi',
  createdAt: '30/12/2026 08:30',
  timeLabel: 'Giao 09:00',
  customerName: 'Khách Giả',
  customerPhone: '0900000009',
  deliveryRecipient: 'Khách Giả · 0900000009',
  deliveryAddress: '12 Đường Giả, Phường Giả, Quận Giả',
  locateNote: 'Cổng xanh',
  items: [
    { qty: 1, name: 'Cơm gà nướng', detail: 'Lớn · + Trứng chiên · Ghi chú: ít sốt', amount: 55000 },
    { qty: 2, name: 'Mì cay', detail: '', amount: 80000 },
  ],
  subtotal: 135000,
  deliveryFee: 10000,
  adjustments: [{ label: 'giảm giá', amount: -5000 }],
  total: 140000,
  payment: 'Chuyển khoản · Đã thu',
  note: 'Giao trước cổng',
}

describe('wrapText', () => {
  it('ngắt theo từ, tôn trọng xuống dòng thủ công và cắt từ quá dài', () => {
    const font = '400 10px sans-serif'
    const lines = wrapText('một hai ba\nbốn', font, 40, measure)
    expect(lines).toEqual(['một hai', 'ba', 'bốn'])
    const long = wrapText('abcdefghijklmnop', font, 33, measure)
    expect(long.length).toBeGreaterThan(1)
    expect(long.join('')).toBe('abcdefghijklmnop')
  })
})

describe('layoutBill (FR-51)', () => {
  it('cùng chiều rộng 448px, scale 1; 3 mức Nhỏ/Vừa/Lớn tăng cỡ chữ rõ (không bị ngược khi in)', () => {
    const small = layoutBill(DOC, { ...DEFAULT_BILL_TEMPLATE, size: 'small' }, measure)
    const medium = layoutBill(DOC, { ...DEFAULT_BILL_TEMPLATE, size: 'medium' }, measure)
    const large = layoutBill(DOC, { ...DEFAULT_BILL_TEMPLATE, size: 'large' }, measure)
    expect(small.width).toBe(448)
    expect(medium.width).toBe(448)
    expect(large.width).toBe(448)
    expect(small.scale).toBe(1)
    expect(medium.scale).toBe(1)
    expect(large.scale).toBe(1)
    const ratio = (size: 'small' | 'medium' | 'large') =>
      BILL_METRICS[size].body / BILL_METRICS[size].width
    expect(ratio('small')).toBeLessThan(ratio('medium'))
    expect(ratio('medium')).toBeLessThan(ratio('large'))
    expect(ratio('medium')).toBeGreaterThan(ratio('small') * 1.15)
    expect(ratio('large')).toBeGreaterThan(ratio('medium') * 1.15)
    expect(small.height).toBeLessThan(medium.height)
    expect(medium.height).toBeLessThan(large.height)
  })

  it('thêm món hoặc ghi chú dài thì ảnh cao lên, không cố định', () => {
    const base = layoutBill(DOC, DEFAULT_BILL_TEMPLATE, measure)
    const moreItems = layoutBill(
      DOC,
      DEFAULT_BILL_TEMPLATE,
      measure,
    )
    const longer = layoutBill(
      {
        ...DOC,
        items: [...DOC.items, { qty: 1, name: 'Kimbap chiên', detail: '', amount: 30000 }],
        note: 'Ghi chú rất dài '.repeat(8),
      },
      DEFAULT_BILL_TEMPLATE,
      measure,
    )
    expect(longer.height).toBeGreaterThan(base.height)
    expect(moreItems.height).toBe(base.height)
  })

  it('bỏ ghi chú nội bộ/cờ cần chú ý: chỉ vẽ những gì có trong BillDoc', () => {
    const layout = layoutBill(DOC, DEFAULT_BILL_TEMPLATE, measure)
    const texts = layout.ops
      .filter((op): op is Extract<(typeof layout.ops)[number], { type: 'text' }> => op.type === 'text')
      .map((op) => op.text)
      .join('\n')
    const flat = texts.replace(/\s+/g, ' ')
    expect(flat).toContain('Cơm gà nướng')
    expect(flat).toContain('Khách Giả · 0900000009')
    expect(flat).toContain('12 Đường Giả, Phường Giả, Quận Giả (Cổng xanh)')
    expect(flat).toContain('Tổng')
    expect(flat).toContain('140.000đ')
    expect(flat).toContain('giảm giá')
    expect(flat).toContain('−5.000đ')
    expect(flat).toContain('Chuyển khoản · Đã thu')
    expect(flat).toContain('Ghi chú: Giao trước cổng')
    expect(flat).toContain('Cảm ơn quý khách!')
  })

  it('thứ tự khối theo mẫu: đổi footer lên đầu thì chữ footer nằm trên thông tin quán', () => {
    const template: BillTemplate = {
      ...DEFAULT_BILL_TEMPLATE,
      sections: ['footer', 'header', 'order', 'customer', 'items', 'totals', 'payment', 'note'],
    }
    const layout = layoutBill(DOC, template, measure)
    const texts = layout.ops.filter(
      (op): op is Extract<(typeof layout.ops)[number], { type: 'text' }> => op.type === 'text',
    )
    const footerIndex = texts.findIndex((op) => op.text === 'Cảm ơn quý khách!')
    const headerIndex = texts.findIndex((op) => op.text === 'Như Ngọc Hồ')
    expect(footerIndex).toBeGreaterThanOrEqual(0)
    expect(headerIndex).toBeGreaterThan(footerIndex)
  })

  it('thông tin quán tuỳ chỉnh (tên, địa chỉ, SĐT) và bỏ khối rỗng', () => {
    const layout = layoutBill(
      { ...DOC, note: null, items: [] },
      {
        ...DEFAULT_BILL_TEMPLATE,
        shopName: 'Quán Giả',
        shopAddress: '1 Đường Giả',
        shopPhone: '0900 000 000',
        footer: '',
      },
      measure,
    )
    const texts = layout.ops
      .filter((op): op is Extract<(typeof layout.ops)[number], { type: 'text' }> => op.type === 'text')
      .map((op) => op.text)
    expect(texts).toContain('Quán Giả')
    expect(texts).toContain('1 Đường Giả')
    expect(texts).toContain('ĐT: 0900 000 000')
    expect(texts.some((text) => text.startsWith('Ghi chú:'))).toBe(false)
  })

  it('ghép nhiều trường trên cùng một hàng (đơn + loại + giờ + giờ đặt) và khách + SĐT', () => {
    const layout = layoutBill(DOC, DEFAULT_BILL_TEMPLATE, measure)
    const texts = layout.ops
      .filter((op): op is Extract<(typeof layout.ops)[number], { type: 'text' }> => op.type === 'text')
      .map((op) => op.text)
    const flat = texts.join(' ').replace(/\s+/g, ' ')
    expect(flat).toContain('Đơn 2512-005 · Giao đi · Giao 09:00 · Đặt 30/12/2026 08:30')
    expect(flat).toContain('Khách: Khách Giả · 0900000009')
  })

  it('khối bị ẩn không vẽ và không có block/marker', () => {
    const layout = layoutBill(
      DOC,
      { ...DEFAULT_BILL_TEMPLATE, hidden: ['customer', 'note'] },
      measure,
    )
    expect(layout.blocks.map((block) => block.id)).not.toContain('customer')
    expect(layout.blocks.map((block) => block.id)).not.toContain('note')
    const texts = layout.ops
      .filter((op): op is Extract<(typeof layout.ops)[number], { type: 'text' }> => op.type === 'text')
      .map((op) => op.text)
      .join('\n')
    expect(texts).not.toContain('Khách Giả')
    expect(texts).not.toContain('Ghi chú: Giao trước cổng')
    expect(texts).toContain('Cơm gà nướng')
  })

  it('trả vị trí từng khối theo thứ tự mẫu và bỏ khối rỗng', () => {
    const layout = layoutBill(DOC, DEFAULT_BILL_TEMPLATE, measure)
    expect(layout.blocks.map((block) => block.id)).toEqual([
      'header',
      'order',
      'customer',
      'items',
      'totals',
      'payment',
      'note',
      'footer',
    ])
    for (let index = 0; index < layout.blocks.length; index += 1) {
      const block = layout.blocks[index]!
      expect(block.top).toBeGreaterThanOrEqual(0)
      expect(block.height).toBeGreaterThan(0)
      if (index > 0) {
        expect(block.top).toBeGreaterThanOrEqual(layout.blocks[index - 1]!.top)
      }
    }

    const noNote = layoutBill({ ...DOC, note: null }, DEFAULT_BILL_TEMPLATE, measure)
    expect(noNote.blocks.map((block) => block.id)).not.toContain('note')

    const reordered = layoutBill(
      DOC,
      { ...DEFAULT_BILL_TEMPLATE, sections: [...DEFAULT_BILL_TEMPLATE.sections].reverse() },
      measure,
    )
    expect(reordered.blocks[0]?.id).toBe('footer')
  })
})
