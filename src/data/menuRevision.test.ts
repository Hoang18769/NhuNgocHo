import { beforeEach, describe, expect, it, vi } from 'vitest'

const maybeSingle = vi.fn()
const eq = vi.fn(() => ({ maybeSingle }))
const select = vi.fn(() => ({ eq }))
const from = vi.fn((_table: string) => ({ select }))

vi.mock('@/lib/supabase', () => ({
  supabase: { from: (table: string) => from(table) },
}))

import { MENU_REVISION_ID, fetchMenuRevision } from './menuRevision'

describe('fetchMenuRevision (D-77)', () => {
  beforeEach(() => {
    from.mockClear()
    select.mockClear()
    eq.mockClear()
    maybeSingle.mockReset()
  })

  it('đọc revision của dòng id = 1', async () => {
    maybeSingle.mockResolvedValue({ data: { revision: 12 }, error: null })

    await expect(fetchMenuRevision()).resolves.toBe(12)
    expect(from).toHaveBeenCalledWith('menu_revision')
    expect(select).toHaveBeenCalledWith('revision')
    expect(eq).toHaveBeenCalledWith('id', MENU_REVISION_ID)
  })

  it('đổi chuỗi số thành số', async () => {
    maybeSingle.mockResolvedValue({ data: { revision: '7' }, error: null })
    await expect(fetchMenuRevision()).resolves.toBe(7)
  })

  it('lỗi truy vấn thì ném lỗi để cache quay về TTL', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { message: 'permission denied' } })
    await expect(fetchMenuRevision()).rejects.toThrow('permission denied')
  })

  it('không có dòng hoặc giá trị không phải số thì ném lỗi', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null })
    await expect(fetchMenuRevision()).rejects.toThrow('Không đọc được phiên bản menu.')

    maybeSingle.mockResolvedValue({ data: { revision: 'abc' }, error: null })
    await expect(fetchMenuRevision()).rejects.toThrow('Không đọc được phiên bản menu.')
  })
})
