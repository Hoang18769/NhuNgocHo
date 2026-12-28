import { describe, expect, it } from 'vitest'
import { formatVnd, formatVndCompact, isValidVndAmount, parseVndInput } from './money'

describe('formatVnd', () => {
  it('định dạng số tiền cơ bản theo kiểu Việt Nam', () => {
    expect(formatVnd(0)).toBe('0đ')
    expect(formatVnd(50000)).toBe('50.000đ')
    expect(formatVnd(1500000)).toBe('1.500.000đ')
  })

  it('làm tròn về đồng, không hiện phần thập phân', () => {
    expect(formatVnd(4999.6)).toBe('5.000đ')
    expect(formatVnd(25000.4)).toBe('25.000đ')
  })

  it('trả về gạch ngang khi giá trị không hợp lệ', () => {
    expect(formatVnd(Number.NaN)).toBe('—')
    expect(formatVnd(Number.POSITIVE_INFINITY)).toBe('—')
  })
})

describe('formatVndCompact', () => {
  it('rút gọn bội số nghìn thành k', () => {
    expect(formatVndCompact(20000)).toBe('20k')
    expect(formatVndCompact(45000)).toBe('45k')
    expect(formatVndCompact(1500000)).toBe('1500k')
    expect(formatVndCompact(-5000)).toBe('-5k')
    expect(formatVndCompact(0)).toBe('0k')
  })

  it('số lẻ giữ đủ đồng và giá trị lỗi trả gạch ngang', () => {
    expect(formatVndCompact(45500)).toBe('45.500đ')
    expect(formatVndCompact(1500)).toBe('1.500đ')
    expect(formatVndCompact(Number.NaN)).toBe('—')
    expect(formatVndCompact(Number.POSITIVE_INFINITY)).toBe('—')
  })
})

describe('parseVndInput', () => {
  it('đọc được chuỗi có dấu chấm và ký hiệu tiền', () => {
    expect(parseVndInput('50.000đ')).toBe(50000)
    expect(parseVndInput('1.500.000')).toBe(1500000)
    expect(parseVndInput(' 25000 ')).toBe(25000)
  })

  it('từ chối chuỗi rỗng, chữ và số âm', () => {
    expect(parseVndInput('')).toBeNull()
    expect(parseVndInput('abc')).toBeNull()
    expect(parseVndInput('-5000')).toBeNull()
  })
})

describe('isValidVndAmount', () => {
  it('chỉ chấp nhận số nguyên không âm', () => {
    expect(isValidVndAmount(50000)).toBe(true)
    expect(isValidVndAmount(0)).toBe(true)
    expect(isValidVndAmount(1.5)).toBe(false)
    expect(isValidVndAmount(-1)).toBe(false)
    expect(isValidVndAmount('50000')).toBe(false)
    expect(isValidVndAmount(null)).toBe(false)
  })
})
