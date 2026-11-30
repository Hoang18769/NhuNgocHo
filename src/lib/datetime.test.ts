import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  formatCountdown,
  formatDate,
  formatDateTime,
  formatTime,
  isoInMinutes,
} from './datetime'

describe('định dạng giờ theo Asia/Ho_Chi_Minh', () => {
  it('đổi UTC sang giờ Việt Nam (UTC+7)', () => {
    expect(formatTime('2026-11-28T02:05:00Z')).toBe('09:05')
    expect(formatTime('2026-11-28T17:00:00Z')).toBe('00:00')
  })

  it('đổi ngày qua mốc nửa đêm', () => {
    expect(formatDate('2026-11-28T17:30:00Z')).toBe('29/11/2026')
    expect(formatDate('2026-11-28T02:00:00Z')).toBe('28/11/2026')
  })

  it('ghép ngày và giờ', () => {
    expect(formatDateTime('2026-11-28T02:05:00Z')).toBe('28/11/2026 09:05')
  })

  it('trả về gạch ngang với giá trị rỗng hoặc sai', () => {
    expect(formatTime(null)).toBe('—')
    expect(formatDate(undefined)).toBe('—')
    expect(formatDateTime('không phải ngày')).toBe('—')
  })
})

describe('isoInMinutes', () => {
  it('cộng phút và trả về chuỗi UTC', () => {
    const from = new Date('2026-11-28T02:00:00Z')
    expect(isoInMinutes(30, from)).toBe('2026-11-28T02:30:00.000Z')
    expect(isoInMinutes(60, from)).toBe('2026-11-28T03:00:00.000Z')
  })
})

describe('formatCountdown', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-28T02:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('đếm ngược theo phút khi còn dưới một giờ', () => {
    expect(formatCountdown('2026-11-28T02:12:00Z')).toBe('còn 12 phút')
  })

  it('đếm ngược theo giờ khi còn hơn một giờ', () => {
    expect(formatCountdown('2026-11-28T03:30:00Z')).toBe('còn 1 giờ 30 phút')
    expect(formatCountdown('2026-11-28T04:00:00Z')).toBe('còn 2 giờ')
  })

  it('báo hết hạn khi đã qua mốc', () => {
    expect(formatCountdown('2026-11-28T01:59:00Z')).toBe('đã hết hạn')
    expect(formatCountdown(null)).toBe('—')
  })
})
