import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bumpTable, cachedFetch, clearCache, peekCache } from './cache'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('cache dữ liệu theo bảng', () => {
  beforeEach(() => {
    clearCache()
  })

  it('dùng lại dữ liệu lần gọi gần nhất khi chưa quá TTL', async () => {
    const fetcher = vi.fn().mockResolvedValue({ price: 30000 })

    const first = await cachedFetch('menu:test', fetcher, { tables: ['products'], ttlMs: 60_000 })
    const second = await cachedFetch('menu:test', fetcher, { tables: ['products'], ttlMs: 60_000 })

    expect(first).toEqual({ price: 30000 })
    expect(second).toEqual({ price: 30000 })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('tải lại khi bảng có dữ liệu mới (realtime đánh dấu)', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce({ price: 30000 })
      .mockResolvedValueOnce({ price: 35000 })

    await cachedFetch('menu:test', fetcher, { tables: ['products'], ttlMs: 60_000 })
    bumpTable('products')
    const after = await cachedFetch('menu:test', fetcher, { tables: ['products'], ttlMs: 60_000 })

    expect(after).toEqual({ price: 35000 })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('bảng khác đổi thì không ảnh hưởng dữ liệu của bảng này', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true })

    await cachedFetch('menu:test', fetcher, { tables: ['products'], ttlMs: 60_000 })
    bumpTable('orders')
    await cachedFetch('menu:test', fetcher, { tables: ['products'], ttlMs: 60_000 })

    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('hết TTL thì tải lại dù không có sự kiện realtime', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce('cũ').mockResolvedValueOnce('mới')

    await cachedFetch('menu:test', fetcher, { tables: ['products'], ttlMs: 10 })
    await sleep(20)
    const after = await cachedFetch('menu:test', fetcher, { tables: ['products'], ttlMs: 10 })

    expect(after).toBe('mới')
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('gộp các lời gọi song song vào một request', async () => {
    let resolve: (value: string) => void = () => {}
    const fetcher = vi.fn(
      () =>
        new Promise<string>((done) => {
          resolve = done
        }),
    )

    const first = cachedFetch('menu:test', fetcher, { tables: [], ttlMs: 60_000 })
    const second = cachedFetch('menu:test', fetcher, { tables: [], ttlMs: 60_000 })
    resolve('xong')

    await expect(first).resolves.toBe('xong')
    await expect(second).resolves.toBe('xong')
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('peekCache đọc được dữ liệu đã tải mà không gọi mạng', async () => {
    await cachedFetch('menu:test', () => Promise.resolve({ ok: 1 }), { tables: [], ttlMs: 60_000 })
    expect(peekCache('menu:test')).toEqual({ ok: 1 })
    expect(peekCache('menu:chưa-có')).toBeNull()
  })
})
