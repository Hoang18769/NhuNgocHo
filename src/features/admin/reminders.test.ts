import { describe, expect, it } from 'vitest'
import {
  ORDER_OVERDUE_MS,
  REMIND_EVERY_MS,
  isOrderOverdue,
  isOverdue,
  nextReminderAt,
  readBoolSetting,
} from './reminders'

const now = new Date('2026-12-07T10:00:00Z').getTime()
const later = new Date('2026-12-07T10:30:00Z').toISOString()

describe('nextReminderAt', () => {
  it('nhắc sau 10 phút khi có request chưa duyệt', () => {
    const result = nextReminderAt(
      [{ status: 'request', awaiting_customer: false, request_expires_at: later }],
      null,
      now,
    )
    expect(result).toBe(now + REMIND_EVERY_MS)
  })

  it('không nhắc khi đang chờ khách xác nhận phí (AC-10)', () => {
    const result = nextReminderAt(
      [{ status: 'request', awaiting_customer: true, request_expires_at: later }],
      null,
      now,
    )
    expect(result).toBeNull()
  })

  it('không nhắc đơn đã duyệt xong', () => {
    const result = nextReminderAt(
      [{ status: 'new', awaiting_customer: false, request_expires_at: later }],
      null,
      now,
    )
    expect(result).toBeNull()
  })

  it('không nhắc đơn request đã quá hạn', () => {
    const result = nextReminderAt(
      [{ status: 'request', awaiting_customer: false, request_expires_at: new Date(now - 1000).toISOString() }],
      null,
      now,
    )
    expect(result).toBeNull()
  })

  it('lần nhắc sau tính từ lần trước, không dồn', () => {
    const result = nextReminderAt(
      [{ status: 'request', awaiting_customer: false, request_expires_at: later }],
      now,
      now,
    )
    expect(result).toBe(now + REMIND_EVERY_MS)
  })

  it('trễ quá chu kỳ thì nhắc ngay bây giờ', () => {
    const result = nextReminderAt(
      [{ status: 'request', awaiting_customer: false, request_expires_at: later }],
      now - REMIND_EVERY_MS * 3,
      now,
    )
    expect(result).toBe(now)
  })
})

describe('readBoolSetting', () => {
  it('đọc boolean thật', () => {
    expect(readBoolSetting(true, false)).toBe(true)
    expect(readBoolSetting(false, true)).toBe(false)
  })

  it('đọc chuỗi do seed cũ', () => {
    expect(readBoolSetting('false', true)).toBe(false)
    expect(readBoolSetting('true', false)).toBe(true)
  })

  it('giá trị lạ dùng mặc định', () => {
    expect(readBoolSetting(null, true)).toBe(true)
    expect(readBoolSetting(undefined, false)).toBe(false)
    expect(readBoolSetting({}, true)).toBe(true)
  })
})

describe('isOverdue', () => {
  it('quá hạn khi mốc đã qua', () => {
    expect(isOverdue({ request_expires_at: new Date(now - 1).toISOString() }, now)).toBe(true)
  })

  it('chưa quá hạn', () => {
    expect(isOverdue({ request_expires_at: later }, now)).toBe(false)
  })

  it('không có mốc thì không coi là quá hạn', () => {
    expect(isOverdue({ request_expires_at: null }, now)).toBe(false)
  })
})

describe('isOrderOverdue (tạm thời 2 giờ từ lúc đặt)', () => {
  const localNow = new Date(2026, 11, 7, 10, 0, 0).getTime()
  const hoursAgo = (hours: number) => new Date(localNow - hours * 60 * 60 * 1000).toISOString()

  it('quá hạn khi đã đặt đủ 2 giờ', () => {
    expect(
      isOrderOverdue({ created_at: hoursAgo(2), type: 'pickup_now', scheduled_for: null }, localNow),
    ).toBe(true)
  })

  it('chưa quá hạn khi mới đặt dưới 2 giờ', () => {
    expect(
      isOrderOverdue({ created_at: hoursAgo(1.9), type: 'pickup_now', scheduled_for: null }, localNow),
    ).toBe(false)
    expect(ORDER_OVERDUE_MS).toBe(7_200_000)
  })

  it('đơn giao / tại quán cũng tính quá hạn theo giờ đặt', () => {
    expect(
      isOrderOverdue({ created_at: hoursAgo(3), type: 'delivery', scheduled_for: null }, localNow),
    ).toBe(true)
    expect(
      isOrderOverdue({ created_at: hoursAgo(3), type: 'dine_in', scheduled_for: null }, localNow),
    ).toBe(true)
  })

  it('đơn hẹn lấy cùng ngày vẫn tính quá hạn', () => {
    const scheduled = new Date(2026, 11, 7, 18, 0, 0).toISOString()
    expect(
      isOrderOverdue({ created_at: hoursAgo(3), type: 'pickup_scheduled', scheduled_for: scheduled }, localNow),
    ).toBe(true)
  })

  it('không tính đơn hẹn lấy khác ngày', () => {
    const tomorrow = new Date(2026, 11, 8, 10, 0, 0).toISOString()
    expect(
      isOrderOverdue({ created_at: hoursAgo(3), type: 'pickup_scheduled', scheduled_for: tomorrow }, localNow),
    ).toBe(false)
    const yesterday = new Date(2026, 11, 6, 10, 0, 0).toISOString()
    expect(
      isOrderOverdue({ created_at: hoursAgo(3), type: 'pickup_scheduled', scheduled_for: yesterday }, localNow),
    ).toBe(false)
  })
})
