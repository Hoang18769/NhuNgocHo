import { describe, expect, it } from 'vitest'
import { isDayClosed, todayInShopTimeZone } from './shopState'

describe('todayInShopTimeZone', () => {
  it('trả ngày theo giờ Việt Nam, không phải UTC', () => {
    // 23:30 giờ VN ngày 08/12 = 16:30 UTC cùng ngày.
    expect(todayInShopTimeZone(new Date('2026-12-08T16:30:00Z'))).toBe('2026-12-08')
  })

  it('qua nửa đêm giờ VN thì sang ngày mới dù UTC còn hôm trước', () => {
    // 00:30 giờ VN ngày 09/12 = 17:30 UTC ngày 08/12.
    expect(todayInShopTimeZone(new Date('2026-12-08T17:30:00Z'))).toBe('2026-12-09')
  })

  it('đúng lúc 00:00 giờ VN', () => {
    expect(todayInShopTimeZone(new Date('2026-12-08T17:00:00Z'))).toBe('2026-12-09')
  })

  it('sát nửa đêm giờ VN vẫn là ngày cũ', () => {
    expect(todayInShopTimeZone(new Date('2026-12-08T16:59:59Z'))).toBe('2026-12-08')
  })

  it('định dạng YYYY-MM-DD để so được với cột date', () => {
    expect(todayInShopTimeZone(new Date('2026-01-05T03:00:00Z'))).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('isDayClosed', () => {
  const dates = [
    { day: '2026-12-08', label: 'Nghỉ lễ', kind: 'closed_all_day', created_at: '' },
  ]

  it('khớp ngày có trong danh sách', () => {
    expect(isDayClosed(dates, '2026-12-08')).toBe(true)
  })

  it('không khớp ngày khác', () => {
    expect(isDayClosed(dates, '2026-12-09')).toBe(false)
  })
})
