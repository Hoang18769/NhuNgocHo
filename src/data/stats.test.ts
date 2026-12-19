import { describe, expect, it } from 'vitest'
import { computeStats } from './stats'

const order = (patch: Record<string, unknown>) => ({
  type: 'pickup_now',
  created_at: '2026-12-16T02:00:00Z',
  ...patch,
})

describe('computeStats (FR-43)', () => {
  it('doanh thu chỉ tính đơn hoàn tất, tỉ lệ tính trên tổng đơn', () => {
    const stats = computeStats(
      [
        order({ id: 1, status: 'completed', total: 50000 }),
        order({ id: 2, status: 'completed', total: 70000 }),
        order({ id: 3, status: 'cancelled', total: 30000 }),
        order({ id: 4, status: 'request', total: 40000 }),
      ],
      [],
    )

    expect(stats.revenue).toBe(120000)
    expect(stats.completedCount).toBe(2)
    expect(stats.cancelRate).toBeCloseTo(0.25)
    expect(stats.requestRate).toBeCloseTo(0.25)
    expect(stats.topCustomers).toEqual([])
  })

  it('tỉ lệ bằng 0 khi không có đơn nào', () => {
    const stats = computeStats([], [])

    expect(stats.totalCount).toBe(0)
    expect(stats.cancelRate).toBe(0)
    expect(stats.requestRate).toBe(0)
  })

  it('khách quen gộp theo tài khoản, chỉ tính đơn hoàn tất, nhiều đơn xếp trước', () => {
    const stats = computeStats(
      [
        order({ id: 1, status: 'completed', total: 50000, customer_id: 7, contact_name: 'Lan', contact_phone: '0900000007' }),
        order({ id: 2, status: 'completed', total: 20000, customer_id: 7, contact_name: 'Lan', contact_phone: '0900000007' }),
        order({ id: 3, status: 'cancelled', total: 99000, customer_id: 7, contact_name: 'Lan', contact_phone: '0900000007' }),
        order({ id: 4, status: 'completed', total: 30000, customer_id: 9, contact_name: 'Minh', contact_phone: '0900000009' }),
      ],
      [],
    )

    expect(stats.topCustomers).toHaveLength(2)
    expect(stats.topCustomers[0]).toEqual({ name: 'Lan', phone: '0900000007', orders: 2, spent: 70000 })
    expect(stats.topCustomers[1]?.orders).toBe(1)
  })

  it('món bán chạy chỉ tính dòng món của đơn trong tập', () => {
    const stats = computeStats(
      [
        order({ id: 1, status: 'completed', total: 0 }),
        order({ id: 2, status: 'completed', total: 0 }),
      ],
      [
        { order_id: 1, product_name: 'Gà mix', quantity: 2 },
        { order_id: 2, product_name: 'Gà mix', quantity: 3 },
        { order_id: 99, product_name: 'Món ngoài khoảng', quantity: 10 },
      ],
    )

    expect(stats.topItems).toEqual([{ name: 'Gà mix', quantity: 5 }])
  })

  it('tính giờ và ngày theo giờ Việt Nam', () => {
    const stats = computeStats([order({ id: 1, status: 'completed', total: 0 })], [])

    // 02:00 UTC = 09:00 ngày 16/12 ở Việt Nam.
    expect(stats.byHour).toEqual([{ hour: 9, count: 1 }])
    expect(stats.byDay).toEqual([{ day: '2026-12-16', count: 1, revenue: 0 }])
  })
})
