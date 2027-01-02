import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readStoredWebSession } from '@/lib/adminSessionStore'

const setSession = vi.fn()
const getSession = vi.fn()
const getAdminNativeSession = vi.fn()

function base64Url(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fakeJwt(payload: Record<string, unknown>): string {
  return `${base64Url({ alg: 'HS256', typ: 'JWT' })}.${base64Url(payload)}.sig`
}

vi.mock('@/lib/supabase', () => ({
  SUPABASE_AUTH_STORAGE_KEY: 'sb-test-auth-token',
  supabase: {
    auth: {
      setSession: (...args: unknown[]) => setSession(...args),
      getSession: (...args: unknown[]) => getSession(...args),
      signOut: vi.fn(),
    },
  },
}))

vi.mock('@/lib/env', () => ({
  env: {
    supabaseUrl: 'https://test.supabase.co',
    supabaseKey: 'anon-test',
  },
}))

vi.mock('@/lib/adminApp', () => ({
  getAdminNativeSession: (...args: unknown[]) => getAdminNativeSession(...args),
  getAdminNativeBridge: () => undefined,
  sendAdminNativeSession: vi.fn(),
  clearAdminNativeSession: vi.fn(),
}))

import { restoreAdminNativeSession } from './auth'

const key = 'sb-test-auth-token'

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  setSession.mockResolvedValue({ error: null })
})

describe('restoreAdminNativeSession', () => {
  it('lấy token native đã xoay vòng khi phiên web lưu token cũ', async () => {
    const oldAccess = fakeJwt({ sub: 'user-1' })
    const nativeAccess = fakeJwt({ sub: 'user-1' })
    localStorage.setItem(
      key,
      JSON.stringify({
        access_token: oldAccess,
        refresh_token: 'web-old-refresh',
        expires_at: 1000,
        user: { id: 'user-1' },
      }),
    )
    getAdminNativeSession.mockReturnValue({
      accessToken: nativeAccess,
      refreshToken: 'native-new-refresh',
      expiresAt: 9999999999,
    })
    await expect(restoreAdminNativeSession()).resolves.toBe(true)
    expect(setSession).toHaveBeenCalledWith({
      access_token: nativeAccess,
      refresh_token: 'native-new-refresh',
    })
    // Không gọi getSession trước khi khôi phục: tránh auth-js tự refresh bằng
    // refresh token cũ rồi xoá phiên.
    expect(getSession).not.toHaveBeenCalled()
  })

  it('vẫn khôi phục khi access token native đã hết hạn nhưng còn refresh token', async () => {
    const nativeAccess = fakeJwt({ sub: 'user-1' })
    localStorage.setItem(
      key,
      JSON.stringify({
        access_token: fakeJwt({ sub: 'user-1' }),
        refresh_token: 'web-old-refresh',
        expires_at: 1000,
        user: { id: 'user-1' },
      }),
    )
    getAdminNativeSession.mockReturnValue({
      accessToken: nativeAccess,
      refreshToken: 'native-new-refresh',
      expiresAt: Math.floor(Date.now() / 1000) - 60,
    })
    await expect(restoreAdminNativeSession()).resolves.toBe(true)
    expect(setSession).toHaveBeenCalledWith({
      access_token: nativeAccess,
      refresh_token: 'native-new-refresh',
    })
  })

  it('không gọi setSession khi phiên web mới hơn', async () => {
    localStorage.setItem(
      key,
      JSON.stringify({
        access_token: fakeJwt({ sub: 'user-1' }),
        refresh_token: 'web-new-refresh',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 'user-1' },
      }),
    )
    getAdminNativeSession.mockReturnValue({
      accessToken: fakeJwt({ sub: 'user-1' }),
      refreshToken: 'native-old-refresh',
      expiresAt: 1000,
    })
    await expect(restoreAdminNativeSession()).resolves.toBe(false)
    expect(setSession).not.toHaveBeenCalled()
  })

  it('bỏ qua phiên native của tài khoản khác hoặc thiếu refresh token khi đã hết hạn', async () => {
    localStorage.setItem(
      key,
      JSON.stringify({
        access_token: fakeJwt({ sub: 'user-1' }),
        refresh_token: 'web-refresh',
        expires_at: 1000,
        user: { id: 'user-1' },
      }),
    )
    getAdminNativeSession.mockReturnValue({
      accessToken: fakeJwt({ sub: 'user-2' }),
      refreshToken: 'native-refresh',
      expiresAt: 9999999999,
    })
    await expect(restoreAdminNativeSession()).resolves.toBe(false)
    getAdminNativeSession.mockReturnValue({
      accessToken: fakeJwt({ sub: 'user-1' }),
      refreshToken: '',
      expiresAt: 500,
    })
    await expect(restoreAdminNativeSession()).resolves.toBe(false)
    expect(setSession).not.toHaveBeenCalled()
  })

  it('trả false khi không có phiên native hoặc setSession lỗi', async () => {
    getAdminNativeSession.mockReturnValue(null)
    await expect(restoreAdminNativeSession()).resolves.toBe(false)

    getAdminNativeSession.mockReturnValue({
      accessToken: fakeJwt({ sub: 'user-1' }),
      refreshToken: 'native-refresh',
      expiresAt: 9999999999,
    })
    setSession.mockResolvedValue({ error: { message: 'invalid' } })
    await expect(restoreAdminNativeSession()).resolves.toBe(false)
    expect(readStoredWebSession(key)).toBeNull()
  })
})
