import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()

vi.mock('@/lib/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}))
vi.mock('./customerActivity', () => ({
  getGuestToken: () => 'guest-token-123456',
}))

import { subscribeGuestPush, subscribePush, unsubscribeGuestPush } from './push'

function bytes(length: number, start: number): Uint8Array {
  return Uint8Array.from({ length }, (_, i) => (start + i) % 256)
}

function toArrayBuffer(data: Uint8Array): ArrayBuffer {
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer
}

function toBase64Url(data: Uint8Array): string {
  return btoa(String.fromCharCode(...data))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

const KEY_BYTES = bytes(65, 4)
const VAPID_KEY = toBase64Url(KEY_BYTES)

describe('subscribePush', () => {
  const requestPermission = vi.fn()

  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://test.supabase.co')
    rpc.mockResolvedValue({ error: null })
    requestPermission.mockReset()
    requestPermission.mockResolvedValue('granted')

    const NotificationMock = { permission: 'default', requestPermission }
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: NotificationMock,
    })
    Object.defineProperty(window, 'PushManager', {
      configurable: true,
      value: class PushManager {},
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    rpc.mockReset()
    delete (window as unknown as { Notification?: unknown }).Notification
    delete (window as unknown as { PushManager?: unknown }).PushManager
    delete (navigator as unknown as { serviceWorker?: unknown }).serviceWorker
  })

  it('gọi xin quyền ngay trong cử chỉ trước khi chờ tải VAPID key, rồi lưu subscription', async () => {
    const subscription = {
      endpoint: 'https://push.example/abc',
      options: { applicationServerKey: toArrayBuffer(KEY_BYTES) },
      getKey: (name: string) =>
        name === 'p256dh' ? toArrayBuffer(bytes(65, 1)) : toArrayBuffer(bytes(16, 2)),
    }
    const subscribe = vi.fn().mockResolvedValue(subscription)
    const registration = {
      pushManager: {
        getSubscription: vi.fn().mockResolvedValue(null),
        subscribe,
      },
    }
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { ready: Promise.resolve(registration) },
    })

    let resolveFetch: (value: unknown) => void = () => {}
    const fetchMock = vi.fn(
      (_url: string, _init?: RequestInit) =>
        new Promise<unknown>((resolve) => {
          resolveFetch = resolve
        }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const pending = subscribePush()

    // requestPermission phải được gọi đồng bộ ngay khi bấm, trước mọi await.
    expect(requestPermission).toHaveBeenCalledTimes(1)
    expect(requestPermission.mock.invocationCallOrder[0]).toBeLessThan(
      fetchMock.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY,
    )
    const firstCall = fetchMock.mock.calls[0]
    expect(firstCall).toBeDefined()
    const [fetchUrl, fetchInit] = firstCall ?? ['', undefined]
    expect(fetchUrl).toBe('https://test.supabase.co/functions/v1/send-push')
    expect(fetchInit?.method).toBe('GET')
    // Không có header tuỳ chỉnh để trình duyệt không gửi CORS preflight OPTIONS.
    expect(fetchInit?.headers).toBeUndefined()

    resolveFetch({
      ok: true,
      json: async () => ({ vapidPublicKey: VAPID_KEY }),
    })

    await expect(pending).resolves.toEqual({ ok: true })
    expect(subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: expect.any(Uint8Array),
    })
    expect(rpc).toHaveBeenCalledWith(
      'upsert_push_subscription',
      expect.objectContaining({
        p_endpoint: subscription.endpoint,
        p_p256dh: expect.any(String),
        p_auth: expect.any(String),
      }),
    )
  })

  it('khách vãng lai lưu subscription qua RPC guest với p_guest_token', async () => {
    const subscription = {
      endpoint: 'https://push.example/guest',
      options: { applicationServerKey: toArrayBuffer(KEY_BYTES) },
      getKey: (name: string) =>
        name === 'p256dh' ? toArrayBuffer(bytes(65, 1)) : toArrayBuffer(bytes(16, 2)),
    }
    const registration = {
      pushManager: {
        getSubscription: vi.fn().mockResolvedValue(null),
        subscribe: vi.fn().mockResolvedValue(subscription),
      },
    }
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { ready: Promise.resolve(registration) },
    })
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ vapidPublicKey: VAPID_KEY }) }),
    )

    await expect(subscribeGuestPush()).resolves.toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith(
      'upsert_guest_push_subscription',
      expect.objectContaining({
        p_guest_token: 'guest-token-123456',
        p_endpoint: subscription.endpoint,
        p_p256dh: expect.any(String),
        p_auth: expect.any(String),
      }),
    )
  })

  it('khách vãng lai tắt thông báo: xoá theo guest_token rồi huỷ subscription', async () => {
    const unsubscribe = vi.fn().mockResolvedValue(true)
    const registration = {
      pushManager: {
        getSubscription: vi
          .fn()
          .mockResolvedValue({ endpoint: 'https://push.example/guest', unsubscribe }),
      },
    }
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { ready: Promise.resolve(registration) },
    })

    await expect(unsubscribeGuestPush()).resolves.toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith('delete_guest_push_subscription', {
      p_guest_token: 'guest-token-123456',
      p_endpoint: 'https://push.example/guest',
    })
    expect(unsubscribe).toHaveBeenCalled()
  })
})
