import { describe, expect, it } from 'vitest'
import {
  DEFAULT_FILTER,
  matchesFilter,
  matchesSearch,
  normalize,
  parsePrepToppings,
  sortOrders,
  splitPrep,
} from './orderQueue'

const base = {
  code: '0812-001',
  contact_name: 'Nguyễn Văn A',
  contact_phone: '0901234567',
  status: 'new' as const,
  type: 'pickup_now' as const,
  payment_status: 'unpaid',
  created_at: '2026-12-07T10:00:00Z',
  scheduled_for: null,
  estimated_ready_at: '2026-12-07T10:30:00Z',
  request_expires_at: null,
}

describe('normalize', () => {
  it('bỏ dấu tiếng Việt và chữ hoa', () => {
    expect(normalize('Cơm Gà Đặc Biệt')).toBe('com ga dac biet')
  })
})

describe('matchesSearch', () => {
  it('tìm không dấu ra tên có dấu', () => {
    expect(matchesSearch(base, 'nguyen van a')).toBe(true)
  })

  it('tìm theo mã đơn', () => {
    expect(matchesSearch(base, '0812')).toBe(true)
  })

  it('tìm theo SĐT', () => {
    expect(matchesSearch(base, '0901234')).toBe(true)
  })

  it('chuỗi rỗng khớp tất cả', () => {
    expect(matchesSearch(base, '   ')).toBe(true)
  })

  it('không khớp thì loại', () => {
    expect(matchesSearch(base, 'tran thi b')).toBe(false)
  })
})

describe('matchesFilter', () => {
  it('lọc theo trạng thái', () => {
    expect(matchesFilter(base, { ...DEFAULT_FILTER, status: 'request' })).toBe(false)
    expect(matchesFilter(base, { ...DEFAULT_FILTER, status: 'new' })).toBe(true)
  })

  it('lọc theo loại đơn', () => {
    expect(matchesFilter(base, { ...DEFAULT_FILTER, type: 'delivery' })).toBe(false)
  })

  it('lọc khách đã báo chuyển khoản', () => {
    expect(matchesFilter(base, { ...DEFAULT_FILTER, paymentClaimedOnly: true })).toBe(false)
    expect(
      matchesFilter({ ...base, payment_status: 'claimed' }, { ...DEFAULT_FILTER, paymentClaimedOnly: true }),
    ).toBe(true)
  })
})

describe('sortOrders', () => {
  const request = {
    ...base,
    code: '0812-002',
    status: 'request' as const,
    request_expires_at: '2026-12-07T10:05:00Z',
  }
  const done = { ...base, code: '0812-003', status: 'completed' as const }

  it('urgency đặt new trước request bất kể giờ tạo', () => {
    const laterNew = { ...base, created_at: '2026-12-07T11:00:00Z' }
    const result = sortOrders([request, done, laterNew], 'urgency')
    expect(result.map((row) => row.status)).toEqual(['new', 'request', 'completed'])
  })

  it('urgency đưa khách đã báo chuyển khoản lên trước trong cùng nhóm', () => {
    const claimed = { ...base, code: '0812-004', payment_status: 'claimed' }
    const result = sortOrders([base, claimed], 'urgency')
    expect(result[0]?.code).toBe('0812-004')
  })

  it('created xếp cũ nhất trước', () => {
    const later = { ...base, code: '0812-009', created_at: '2026-12-07T12:00:00Z' }
    const result = sortOrders([later, base], 'created')
    expect(result[0]?.code).toBe('0812-001')
  })

  it('ready dùng scheduled_for trước estimated_ready_at', () => {
    const scheduled = {
      ...base,
      code: '0812-010',
      scheduled_for: '2026-12-07T09:00:00Z',
    }
    const result = sortOrders([base, scheduled], 'ready')
    expect(result[0]?.code).toBe('0812-010')
  })

  it('không sửa mảng gốc', () => {
    const input = [request, base]
    sortOrders(input, 'urgency')
    expect(input[0]?.status).toBe('request')
  })
})

describe('splitPrep', () => {
  it('tách đơn new ra danh sách chuẩn bị', () => {
    const { readyToPrepare, rest } = splitPrep([
      { status: 'new' as const },
      { status: 'request' as const },
      { status: 'new' as const },
    ])
    expect(readyToPrepare).toHaveLength(2)
    expect(rest).toHaveLength(1)
  })
})

describe('parsePrepToppings', () => {
  it('đọc mảng jsonb hợp lệ', () => {
    expect(
      parsePrepToppings([
        { id: 1, name: 'Trứng', quantity: 2, note: null, is_made: false },
      ]),
    ).toEqual([{ id: 1, name: 'Trứng', quantity: 2, note: null, is_made: false }])
  })

  it('giá trị không phải mảng trả rỗng', () => {
    expect(parsePrepToppings(null)).toEqual([])
    expect(parsePrepToppings('[]')).toEqual([])
  })

  it('bỏ phần tử thiếu id hoặc số lượng', () => {
    expect(parsePrepToppings([{ name: 'Trứng' }, { id: 2, quantity: 1, name: 'Kim chi' }])).toHaveLength(1)
  })
})
