import { describe, expect, it } from 'vitest'
import { REMIND_EVERY_MS, isOverdue, nextReminderAt, readBoolSetting } from './reminders'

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
