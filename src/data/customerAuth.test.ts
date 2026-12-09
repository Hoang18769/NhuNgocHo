import { describe, expect, it } from 'vitest'
import { emailForPhone, normalizePhone } from './customerAuth'

describe('normalizePhone', () => {
  it('nhận SĐT 10 số', () => {
    expect(normalizePhone('0901234567')).toBe('0901234567')
  })

  it('bỏ khoảng trắng, dấu chấm, gạch, ngoặc', () => {
    expect(normalizePhone('090 123.45-67')).toBe('0901234567')
    expect(normalizePhone('(090) 123 4567')).toBe('0901234567')
  })

  it('từ chối SĐT sai dạng', () => {
    expect(normalizePhone('901234567')).toBeNull()
    expect(normalizePhone('09012345678')).toBeNull()
    expect(normalizePhone('1900123456')).toBeNull()
    expect(normalizePhone('abc')).toBeNull()
    expect(normalizePhone('')).toBeNull()
  })
})

describe('emailForPhone', () => {
  it('dẫn xuất email nội bộ từ SĐT', () => {
    expect(emailForPhone('0901234567')).toBe('p0901234567@khach.nhungocho.local')
  })

  it('chuẩn hoá trước khi dẫn xuất', () => {
    expect(emailForPhone('090 123 4567')).toBe('p0901234567@khach.nhungocho.local')
  })

  it('hai cách viết cùng SĐT ra cùng email (chống trùng tài khoản)', () => {
    expect(emailForPhone('090.123.4567')).toBe(emailForPhone('0901234567'))
  })
})
