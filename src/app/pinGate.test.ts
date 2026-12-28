import { describe, expect, it } from 'vitest'
import { CHANGE_PIN_PATH, isPinChangeLocked } from './pinGate'

describe('isPinChangeLocked — Q-36 A', () => {
  it('khoá mọi màn khách khi còn must_change_pin', () => {
    expect(isPinChangeLocked(true, '/menu')).toBe(true)
    expect(isPinChangeLocked(true, '/account')).toBe(true)
    expect(isPinChangeLocked(true, '/checkout')).toBe(true)
    expect(isPinChangeLocked(true, '/')).toBe(true)
  })

  it('mở màn đổi PIN khi còn must_change_pin', () => {
    expect(isPinChangeLocked(true, CHANGE_PIN_PATH)).toBe(false)
  })

  it('không khoá khi must_change_pin=false', () => {
    expect(isPinChangeLocked(false, '/menu')).toBe(false)
    expect(isPinChangeLocked(false, '/account')).toBe(false)
  })
})
