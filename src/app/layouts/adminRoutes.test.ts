import { describe, expect, it } from 'vitest'
import { ADMIN_BOTTOM_NAV, ADMIN_MORE_NAV, ADMIN_NAV_ITEMS } from './adminRoutes'

describe('adminRoutes — bottom nav 5 mục, Bấm đơn ở giữa', () => {
  it('xếp Đơn, Menu, Bấm đơn (accent), Chat; thêm nút Thêm thành 5 mục, Bấm đơn chính giữa', () => {
    expect(ADMIN_BOTTOM_NAV.map((item) => item.label)).toEqual([
      'Đơn',
      'Menu',
      'Bấm đơn',
      'Chat',
    ])
    expect(ADMIN_BOTTOM_NAV.find((item) => item.to === '/admin/order-entry')).toMatchObject({
      accent: true,
    })
    expect(ADMIN_BOTTOM_NAV.filter((item) => item.accent).map((item) => item.to)).toEqual([
      '/admin/order-entry',
    ])
    // AdminLayout nối nút “Thêm” sau cùng: tổng 5 mục, Bấm đơn ở index 2 (giữa).
    const withMore = [...ADMIN_BOTTOM_NAV, { label: 'Thêm' }]
    expect(withMore).toHaveLength(5)
    expect(withMore[2]?.label).toBe('Bấm đơn')
  })

  it('drawer Thêm không còn Bấm đơn và vẫn chứa các mục còn lại', () => {
    expect(ADMIN_MORE_NAV.some((item) => item.to === '/admin/order-entry')).toBe(false)
    expect(ADMIN_MORE_NAV.some((item) => item.to === '/admin/products')).toBe(false)
    expect(ADMIN_MORE_NAV.some((item) => item.to === '/admin/settings')).toBe(true)
    expect(ADMIN_MORE_NAV).toHaveLength(ADMIN_NAV_ITEMS.length - ADMIN_BOTTOM_NAV.length)
  })

  it('đưa CSDL, QR, Góp ý xuống cuối danh sách (Đăng xuất render sau cùng ở layout)', () => {
    expect(ADMIN_NAV_ITEMS.slice(-3).map((item) => item.label)).toEqual(['CSDL', 'QR', 'Góp ý'])
    expect(ADMIN_MORE_NAV.slice(-3).map((item) => item.label)).toEqual(['CSDL', 'QR', 'Góp ý'])
  })
})
