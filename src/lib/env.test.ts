import { describe, expect, it } from 'vitest'
import { isAllowedSupabaseUrl } from './env'

describe('isAllowedSupabaseUrl', () => {
  it('nhận https cho máy chủ thật', () => {
    expect(isAllowedSupabaseUrl('https://lzbqgdnamrqsmylvsjvo.supabase.co')).toBe(true)
    expect(isAllowedSupabaseUrl('https://example.com')).toBe(true)
  })

  it('nhận http cho stack local', () => {
    expect(isAllowedSupabaseUrl('http://127.0.0.1:54321')).toBe(true)
    expect(isAllowedSupabaseUrl('http://localhost:54321')).toBe(true)
    expect(isAllowedSupabaseUrl('http://[::1]:54321')).toBe(true)
  })

  it('chặn http với máy chủ ngoài', () => {
    expect(isAllowedSupabaseUrl('http://example.com')).toBe(false)
    expect(isAllowedSupabaseUrl('http://lzbqgdnamrqsmylvsjvo.supabase.co')).toBe(false)
  })

  it('chặn http trên mạng LAN', () => {
    expect(isAllowedSupabaseUrl('http://192.168.1.10:54321')).toBe(false)
    expect(isAllowedSupabaseUrl('http://10.0.0.5:54321')).toBe(false)
  })

  it('chặn giao thức khác', () => {
    expect(isAllowedSupabaseUrl('ftp://localhost')).toBe(false)
    expect(isAllowedSupabaseUrl('javascript:alert(1)')).toBe(false)
  })

  it('chặn chuỗi hỏng', () => {
    expect(isAllowedSupabaseUrl('khong-phai-url')).toBe(false)
    expect(isAllowedSupabaseUrl('')).toBe(false)
  })
})
