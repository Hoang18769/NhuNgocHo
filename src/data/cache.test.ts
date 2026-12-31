import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bumpTable, cachedByRevision, cachedFetch, clearCache, peekCache } from './cache'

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

describe('cache theo revision server (D-77)', () => {
  beforeEach(() => {
    clearCache()
  })

  it('chỉ tải lại khi revision server mới hơn; bằng/cũ hơn dùng cache dù hết TTL', async () => {
    let revision = 5
    const getServerRevision = vi.fn(async () => revision)
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce({ price: 30000 })
      .mockResolvedValueOnce({ price: 35000 })
    const options = {
      tables: ['products'],
      ttlMs: 1,
      persist: false,
      getServerRevision,
    }

    expect(await cachedByRevision('menu:public', fetcher, options)).toEqual({ price: 30000 })
    expect(fetcher).toHaveBeenCalledTimes(1)

    await sleep(10)
    expect(await cachedByRevision('menu:public', fetcher, options)).toEqual({ price: 30000 })
    expect(fetcher).toHaveBeenCalledTimes(1)

    revision = 4
    expect(await cachedByRevision('menu:public', fetcher, options)).toEqual({ price: 30000 })
    expect(fetcher).toHaveBeenCalledTimes(1)

    revision = 6
    expect(await cachedByRevision('menu:public', fetcher, options)).toEqual({ price: 35000 })
    expect(fetcher).toHaveBeenCalledTimes(2)

    expect(await cachedByRevision('menu:public', fetcher, options)).toEqual({ price: 35000 })
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(getServerRevision).toHaveBeenCalledTimes(5)
  })

  it('lần đầu chưa có cache thì tải toàn bộ và lưu revision server', async () => {
    const getServerRevision = vi.fn(async () => 10)
    const fetcher = vi.fn().mockResolvedValue({ items: [1, 2] })

    const data = await cachedByRevision('menu:admin', fetcher, {
      tables: ['products'],
      ttlMs: 60_000,
      persist: false,
      getServerRevision,
    })

    expect(data).toEqual({ items: [1, 2] })
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(getServerRevision).toHaveBeenCalledTimes(1)
  })

  it('không đọc được revision server thì quay về TTL + bảng và trả cache cũ khi tải lỗi', async () => {
    const getServerRevision = vi
      .fn<() => Promise<number | null>>()
      .mockRejectedValue(new Error('offline'))
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce('cũ')
      .mockResolvedValueOnce('mới')
      .mockRejectedValueOnce(new Error('mất mạng'))
    const options = {
      tables: ['products'],
      ttlMs: 60_000,
      persist: false,
      getServerRevision,
    }

    expect(await cachedByRevision('menu:fallback', fetcher, options)).toBe('cũ')
    expect(await cachedByRevision('menu:fallback', fetcher, options)).toBe('cũ')
    expect(fetcher).toHaveBeenCalledTimes(1)

    bumpTable('products')
    expect(await cachedByRevision('menu:fallback', fetcher, options)).toBe('mới')
    expect(fetcher).toHaveBeenCalledTimes(2)

    bumpTable('products')
    expect(await cachedByRevision('menu:fallback', fetcher, options)).toBe('mới')
    expect(fetcher).toHaveBeenCalledTimes(3)
  })

  it('gộp lời gọi song song (kể cả lúc hỏi revision) vào một request', async () => {
    let resolveRevision: (value: number) => void = () => {}
    const getServerRevision = vi.fn(
      () =>
        new Promise<number>((done) => {
          resolveRevision = done
        }),
    )
    const fetcher = vi.fn().mockResolvedValue('xong')
    const options = { tables: [], ttlMs: 60_000, persist: false, getServerRevision }

    const first = cachedByRevision('menu:parallel', fetcher, options)
    const second = cachedByRevision('menu:parallel', fetcher, options)
    resolveRevision(3)

    await expect(first).resolves.toBe('xong')
    await expect(second).resolves.toBe('xong')
    expect(getServerRevision).toHaveBeenCalledTimes(1)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})
