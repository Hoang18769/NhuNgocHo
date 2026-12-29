import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  ORDER_ENTRY_DRAFT_KEY,
  clearOrderEntryDraft,
  hasOrderEntryDraftContent,
  loadOrderEntryDraft,
  parseOrderEntryDraft,
  saveOrderEntryDraft,
  type OrderEntryDraft,
} from './orderEntryDraft'

function draft(partial: Partial<OrderEntryDraft> = {}): OrderEntryDraft {
  return {
    lines: [
      {
        key: 'line-1',
        productId: 1,
        name: 'Cơm gà Hải Nam',
        basePrice: 45000,
        quantity: 2,
        choiceIds: [1, 6],
        toppings: [{ productId: 4, name: 'Trứng ốp la', basePrice: 10000 }],
        note: 'ít cay',
      },
    ],
    contactName: 'Bàn 5',
    note: 'gói mang về',
    adjustments: [{ key: 'adj-1', amountText: '-5000', label: 'giảm giá' }],
    paymentMethod: 'momo',
    paid: false,
    ...partial,
  }
}

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  localStorage.clear()
})

describe('orderEntryDraft — lưu đơn nháp cục bộ (D-65)', () => {
  it('lưu/đọc lại đủ món, ghi chú, khoản phụ thu, thanh toán', () => {
    saveOrderEntryDraft(draft())
    expect(loadOrderEntryDraft()).toEqual(draft())
  })

  it('nội dung trống thì không lưu và xoá bản nháp cũ', () => {
    const empty = draft({ lines: [], contactName: '', note: '', adjustments: [] })
    expect(hasOrderEntryDraftContent(empty)).toBe(false)
    saveOrderEntryDraft(draft())
    saveOrderEntryDraft(empty)
    expect(localStorage.getItem(ORDER_ENTRY_DRAFT_KEY)).toBeNull()
    expect(loadOrderEntryDraft()).toBeNull()
  })

  it('chỉ có tên bàn, ghi chú hoặc khoản phụ thu vẫn coi là có nháp', () => {
    const base = draft({ lines: [], contactName: '', note: '', adjustments: [] })
    expect(hasOrderEntryDraftContent({ ...base, contactName: 'Bàn 2' })).toBe(true)
    expect(hasOrderEntryDraftContent({ ...base, note: 'mang về' })).toBe(true)
    expect(
      hasOrderEntryDraftContent({
        ...base,
        adjustments: [{ key: 'adj-1', amountText: '', label: 'giảm giá' }],
      }),
    ).toBe(true)
    expect(
      hasOrderEntryDraftContent({
        ...base,
        adjustments: [{ key: 'adj-1', amountText: '', label: '' }],
      }),
    ).toBe(false)
  })

  it('dữ liệu hỏng hoặc sai cấu trúc thì bỏ qua, không ném lỗi, xoá key', () => {
    localStorage.setItem(ORDER_ENTRY_DRAFT_KEY, '{not json')
    expect(loadOrderEntryDraft()).toBeNull()
    expect(localStorage.getItem(ORDER_ENTRY_DRAFT_KEY)).toBeNull()

    localStorage.setItem(
      ORDER_ENTRY_DRAFT_KEY,
      JSON.stringify({ ...draft(), paymentMethod: 'bitcoin' }),
    )
    expect(loadOrderEntryDraft()).toBeNull()

    expect(parseOrderEntryDraft({ lines: [{ key: 'x', productId: 1 }] })).toBeNull()
    expect(parseOrderEntryDraft(null)).toBeNull()
  })

  it('clear xoá bản nháp đang lưu', () => {
    saveOrderEntryDraft(draft())
    clearOrderEntryDraft()
    expect(loadOrderEntryDraft()).toBeNull()
  })
})
