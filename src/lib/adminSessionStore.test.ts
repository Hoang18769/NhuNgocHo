import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  authStorageKeyFromUrl,
  decodeJwtSubject,
  mergeNativeTokensIntoWebSession,
  parseStoredWebSession,
  readStoredWebSession,
  seedNativeSessionIntoWebStorage,
  shouldAdoptNativeSession,
  type NativeSessionTokens,
} from './adminSessionStore'

function base64Url(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fakeJwt(payload: Record<string, unknown>): string {
  return `${base64Url({ alg: 'HS256', typ: 'JWT' })}.${base64Url(payload)}.sig`
}

const key = 'sb-test-auth-token'

beforeEach(() => {
  localStorage.clear()
  delete window.NhuNgocHoAdmin
})

describe('adminSessionStore - khóa lưu phiên và đọc token', () => {
  it('suy ra khóa localStorage từ hostname Supabase', () => {
    expect(authStorageKeyFromUrl('https://lzbqgdnamrqsmylvsjvo.supabase.co')).toBe(
      'sb-lzbqgdnamrqsmylvsjvo-auth-token',
    )
    expect(authStorageKeyFromUrl('http://127.0.0.1:54321')).toBe('sb-127-auth-token')
  })

  it('giải mã sub trong JWT, token hỏng trả chuỗi rỗng', () => {
    expect(decodeJwtSubject(fakeJwt({ sub: 'user-1' }))).toBe('user-1')
    expect(decodeJwtSubject('không-phải-jwt')).toBe('')
    expect(decodeJwtSubject('a.b.c')).toBe('')
    expect(decodeJwtSubject(null)).toBe('')
  })

  it('đọc JSON phiên web, lỗi/trống trả null', () => {
    expect(parseStoredWebSession(null)).toBeNull()
    expect(parseStoredWebSession('{hỏng')).toBeNull()
    expect(parseStoredWebSession('[]')).not.toBeNull()
    localStorage.setItem(key, '{"access_token":"a"}')
    expect(readStoredWebSession(key)).toEqual({ access_token: 'a' })
  })
})

describe('shouldAdoptNativeSession - chọn phiên mới hơn, cùng tài khoản', () => {
  const native: NativeSessionTokens = {
    accessToken: fakeJwt({ sub: 'user-1' }),
    refreshToken: 'native-refresh',
    expiresAt: 2000,
  }

  it('lấy native khi web chưa có phiên', () => {
    expect(shouldAdoptNativeSession(native, null, 1000)).toBe(true)
  })

  it('không lấy native nếu phiên web của tài khoản khác', () => {
    const web = {
      access_token: fakeJwt({ sub: 'user-2' }),
      refresh_token: 'web-refresh',
      expires_at: 1000,
    }
    expect(shouldAdoptNativeSession(native, web, 1000)).toBe(false)
  })

  it('lấy native khi native mới hơn', () => {
    const web = { access_token: fakeJwt({ sub: 'user-1' }), refresh_token: 'web-refresh', expires_at: 1500 }
    expect(shouldAdoptNativeSession(native, web, 1000)).toBe(true)
  })

  it('giữ web khi web mới hơn, kể cả khi native vẫn còn hạn', () => {
    const web = { access_token: fakeJwt({ sub: 'user-1' }), refresh_token: 'web-refresh', expires_at: 3000 }
    expect(shouldAdoptNativeSession(native, web, 1000)).toBe(false)
  })

  it('cùng thời điểm hết hạn nhưng refresh token native mới hơn thì lấy native', () => {
    const web = { access_token: fakeJwt({ sub: 'user-1' }), refresh_token: 'web-refresh', expires_at: 2000 }
    expect(shouldAdoptNativeSession(native, web, 1000)).toBe(true)
    const same = { ...web, refresh_token: 'native-refresh' }
    expect(shouldAdoptNativeSession(native, same, 1000)).toBe(false)
  })

  it('không lấy native đã hết hạn và không có refresh token', () => {
    const stale: NativeSessionTokens = { ...native, refreshToken: '', expiresAt: 500 }
    expect(shouldAdoptNativeSession(stale, null, 1000)).toBe(false)
  })
})

describe('mergeNativeTokensIntoWebSession', () => {
  const native: NativeSessionTokens = {
    accessToken: fakeJwt({ sub: 'user-1' }),
    refreshToken: 'native-refresh',
    expiresAt: 2000,
  }

  it('thay token native, giữ nguyên user và trường khác', () => {
    const raw = JSON.stringify({
      access_token: fakeJwt({ sub: 'user-1' }),
      refresh_token: 'web-refresh',
      expires_at: 1000,
      token_type: 'bearer',
      user: { id: 'user-1', email: 'admin@example.test' },
    })
    const merged = parseStoredWebSession(mergeNativeTokensIntoWebSession(raw, native))
    expect(merged).toMatchObject({
      access_token: native.accessToken,
      refresh_token: 'native-refresh',
      expires_at: 2000,
      token_type: 'bearer',
      user: { id: 'user-1', email: 'admin@example.test' },
    })
  })

  it('từ chối gộp phiên khác tài khoản hoặc phiên web trống/hỏng', () => {
    const other = JSON.stringify({
      access_token: fakeJwt({ sub: 'user-2' }),
      refresh_token: 'web-refresh',
      expires_at: 1000,
    })
    expect(mergeNativeTokensIntoWebSession(other, native)).toBeNull()
    expect(mergeNativeTokensIntoWebSession(null, native)).toBeNull()
    expect(mergeNativeTokensIntoWebSession('{hỏng', native)).toBeNull()
  })
})

describe('seedNativeSessionIntoWebStorage - ghi token native trước khi tạo client', () => {
  it('ghi token native mới hơn vào localStorage', () => {
    const nativeAccess = fakeJwt({ sub: 'user-1' })
    window.NhuNgocHoAdmin = {
      getSession: () =>
        JSON.stringify({
          ok: true,
          accessToken: nativeAccess,
          refreshToken: 'native-refresh',
          expiresAt: 2000,
        }),
    }
    const webAccess = fakeJwt({ sub: 'user-1' })
    localStorage.setItem(
      key,
      JSON.stringify({
        access_token: webAccess,
        refresh_token: 'web-refresh',
        expires_at: 1000,
        user: { id: 'user-1' },
      }),
    )
    expect(seedNativeSessionIntoWebStorage(key, 500)).toBe(true)
    const stored = readStoredWebSession(key)
    expect(stored?.access_token).toBe(nativeAccess)
    expect(stored?.refresh_token).toBe('native-refresh')
    expect(stored?.user).toEqual({ id: 'user-1' })
  })

  it('không ghi đè phiên web mới hơn hoặc khi chưa có phiên web', () => {
    const getSession = vi.fn().mockReturnValue(
      JSON.stringify({
        ok: true,
        accessToken: fakeJwt({ sub: 'user-1' }),
        refreshToken: 'native-refresh',
        expiresAt: 1000,
      }),
    )
    window.NhuNgocHoAdmin = { getSession }
    expect(seedNativeSessionIntoWebStorage(key, 500)).toBe(false)
    expect(localStorage.getItem(key)).toBeNull()

    const webRaw = JSON.stringify({
      access_token: fakeJwt({ sub: 'user-1' }),
      refresh_token: 'web-refresh',
      expires_at: 3000,
    })
    localStorage.setItem(key, webRaw)
    expect(seedNativeSessionIntoWebStorage(key, 500)).toBe(false)
    expect(localStorage.getItem(key)).toBe(webRaw)
  })

  it('không ghi khi không có cầu nối native', () => {
    localStorage.setItem(key, '{"access_token":"a","refresh_token":"r","expires_at":1}')
    expect(seedNativeSessionIntoWebStorage(key, 500)).toBe(false)
  })
})
