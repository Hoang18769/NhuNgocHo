import { describe, expect, it } from 'vitest'
import { matchesProductSearch, normalizeSearchText, searchTokens } from './productSearch'

const product = (name: string, description: string | null = null) => ({ name, description })

describe('tìm kiếm món admin (bỏ dấu, tách từ, tên + mô tả)', () => {
  it('bỏ dấu tiếng Việt và đ → d', () => {
    expect(normalizeSearchText('Khoai tây lắc phô mai Đặc biệt')).toBe(
      'khoai tay lac pho mai dac biet',
    )
    expect(normalizeSearchText('TRÀ SỮA THÁI ĐỎ')).toBe('tra sua thai do')
    expect(searchTokens('  Trà   đào  ')).toEqual(['tra', 'dao'])
  })

  it('khớp tên không dấu, không phân biệt hoa thường', () => {
    const p = product('Khoai tây lắc phô mai hoặc xí muội')
    expect(matchesProductSearch(p, 'khoai tay')).toBe(true)
    expect(matchesProductSearch(p, 'KHOAI TAY LAC')).toBe(true)
    expect(matchesProductSearch(p, 'khoai tay pho mai')).toBe(true)
    expect(matchesProductSearch(p, 'khoai tay dai')).toBe(false)
  })

  it('tách từ: mọi từ phải xuất hiện, không cần đúng thứ tự', () => {
    const p = product('Trà sữa thái đỏ')
    expect(matchesProductSearch(p, 'thai tra')).toBe(true)
    expect(matchesProductSearch(p, 'tra sua do')).toBe(true)
    expect(matchesProductSearch(p, 'tra sua xanh')).toBe(false)
  })

  it('tìm cả trong mô tả', () => {
    const p = product('Mì Samyang', 'Mì Hàn cay phô mai')
    expect(matchesProductSearch(p, 'mi han')).toBe(true)
    expect(matchesProductSearch(p, 'pho mai')).toBe(true)
    expect(matchesProductSearch(p, 'com chien')).toBe(false)
  })

  it('mô tả null hoặc rỗng vẫn tìm theo tên', () => {
    expect(matchesProductSearch(product('Cà phê sữa', null), 'ca phe')).toBe(true)
    expect(matchesProductSearch(product('Cà phê sữa', ''), 'ca phe')).toBe(true)
    expect(matchesProductSearch(product('Cà phê sữa', null), 'tra')).toBe(false)
  })

  it('truy vấn rỗng khớp tất cả', () => {
    const p = product('Set 1', 'Kimbap xúc xích')
    expect(matchesProductSearch(p, '')).toBe(true)
    expect(matchesProductSearch(p, '   ')).toBe(true)
  })
})
