import { describe, expect, it } from 'vitest'
import { describePushError } from './pushErrors'

describe('describePushError', () => {
  it('dịch các mã lỗi push quen thuộc', () => {
    expect(describePushError('PERMISSION_DENIED')).toContain('từ chối quyền')
    expect(describePushError('VAPID_KEY_MISSING')).toContain('cấu hình')
    expect(describePushError('NOT_ADMIN')).toContain('quyền quản trị')
  })

  it('giải thích lỗi push service error của Brave/Edge', () => {
    const message = describePushError(
      'Registration failed - push service error. Vui lòng thử lại.',
    )
    expect(message).toContain('Brave')
    expect(message).toContain('Use Google services for push messaging')
    expect(message).toContain('Windows')
  })

  it('giữ lỗi lạ nhưng cắt ngắn', () => {
    expect(describePushError('X'.repeat(300))).toContain('X'.repeat(120))
    expect(describePushError('X'.repeat(300))).not.toContain('X'.repeat(121))
  })
})
