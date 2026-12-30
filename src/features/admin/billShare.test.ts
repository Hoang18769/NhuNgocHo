import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_BILL_TEMPLATE } from '@/lib/billTemplate'

const notifyError = vi.fn()
const notifyInfo = vi.fn()
const notifySuccess = vi.fn()
const renderBillToCanvas = vi.fn()
const fetchPrintMode = vi.fn()

vi.mock('@/lib/notify', () => ({
  notifyError: (...args: unknown[]) => notifyError(...args),
  notifyInfo: (...args: unknown[]) => notifyInfo(...args),
  notifySuccess: (...args: unknown[]) => notifySuccess(...args),
}))

vi.mock('@/data/settings', async () => {
  const actual = await vi.importActual<typeof import('@/data/settings')>('@/data/settings')
  return {
    ...actual,
    fetchPrintMode: (...args: unknown[]) => fetchPrintMode(...args),
  }
})

vi.mock('./billCanvas', async () => {
  const actual = await vi.importActual<typeof import('./billCanvas')>('./billCanvas')
  return {
    ...actual,
    renderBillToCanvas: (...args: unknown[]) => renderBillToCanvas(...args),
  }
})

import { canvasToPngFile } from './billCanvas'
import { PRINT_APP_STORAGE_KEY } from '@/lib/printSettings'
import { isAbortError, printOrderBill, shareBillImage } from './billShare'
import type { OrderDetail } from '@/data/orders'

// PNG 1x1 giả (base64) — chỉ cần canvas.toDataURL trả chuỗi hợp lệ để tạo File.
const ONE_PX_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l0Vw2QAAAABJRU5ErkJggg=='

function fakeCanvas(): HTMLCanvasElement {
  return { toDataURL: () => ONE_PX_PNG } as unknown as HTMLCanvasElement
}

class FakeFile extends Blob {
  name: string
  lastModified = 0
  constructor(parts: BlobPart[], name: string, options?: FilePropertyBag) {
    super(parts, options)
    this.name = name
  }
}

const ORDER = {
  id: 42,
  code: '2512-005',
  items: [],
  adjustments: [],
  type: 'dine_in',
  status: 'completed',
  contact_name: 'Khách Giả',
  contact_phone: '0900000009',
  created_at: '2026-12-30T01:30:00Z',
  payment_method: 'cash',
  payment_status: 'paid',
  subtotal: 0,
  delivery_fee: 0,
  adjustment_amount: 0,
  total: 0,
  note: null,
} as unknown as OrderDetail

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('File', FakeFile)
  window.localStorage.clear()
  fetchPrintMode.mockResolvedValue('manual')
  renderBillToCanvas.mockReturnValue(fakeCanvas())
})

describe('canvasToPngFile', () => {
  it('tạo File PNG đúng tên và nội dung byte', () => {
    const file = canvasToPngFile(fakeCanvas(), 'hoa-don-2512-005.png')
    expect(file.name).toBe('hoa-don-2512-005.png')
    expect(file.type).toBe('image/png')
    expect(file.size).toBeGreaterThan(0)
  })
})

describe('shareBillImage (FR-51, D-67)', () => {
  it('gọi navigator.share với tệp PNG ngay khi được phép', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    const canShare = vi.fn().mockReturnValue(true)
    const download = vi.fn()
    const outcome = await shareBillImage(fakeCanvas(), 'hoa-don-1.png', { share, canShare, download })
    expect(outcome).toBe('shared')
    expect(download).not.toHaveBeenCalled()
    expect(canShare).toHaveBeenCalledTimes(1)
    const payload = share.mock.calls[0]?.[0] as ShareData
    expect(payload.files?.[0]?.name).toBe('hoa-don-1.png')
    expect(payload.files?.[0]?.type).toBe('image/png')
  })

  it('người dùng huỷ bảng chia sẻ (AbortError) → cancelled, không tải thay thế', async () => {
    const abortError = Object.assign(new Error('cancelled'), { name: 'AbortError' })
    const share = vi.fn().mockRejectedValue(abortError)
    const download = vi.fn()
    const outcome = await shareBillImage(fakeCanvas(), 'hoa-don-1.png', {
      share,
      canShare: () => true,
      download,
    })
    expect(outcome).toBe('cancelled')
    expect(download).not.toHaveBeenCalled()
    expect(isAbortError(abortError)).toBe(true)
    expect(isAbortError(new Error('khác'))).toBe(false)
  })

  it('không hỗ trợ chia sẻ tệp (canShare=false hoặc không có share) → tải PNG', async () => {
    const share = vi.fn()
    const download = vi.fn()
    expect(
      await shareBillImage(fakeCanvas(), 'hoa-don-1.png', {
        share,
        canShare: () => false,
        download,
      }),
    ).toBe('downloaded')
    expect(share).not.toHaveBeenCalled()
    expect(download).toHaveBeenCalledTimes(1)
    expect((download.mock.calls[0]?.[0] as File).name).toBe('hoa-don-1.png')

    const download2 = vi.fn()
    expect(
      await shareBillImage(fakeCanvas(), 'hoa-don-2.png', { download: download2 }),
    ).toBe('downloaded')
    expect(download2).toHaveBeenCalledTimes(1)
  })

  it('share lỗi không phải AbortError thì tải ảnh thay thế', async () => {
    const download = vi.fn()
    const share = vi.fn().mockRejectedValue(new Error('NotAllowedError'))
    const outcome = await shareBillImage(fakeCanvas(), 'hoa-don-1.png', {
      share,
      canShare: () => true,
      download,
    })
    expect(outcome).toBe('downloaded')
    expect(download).toHaveBeenCalledTimes(1)
  })

  it('cầu nối native thủ công (mặc định) mở bảng chia sẻ → chooser, không gọi share/tải', async () => {
    const nativePrint = vi.fn().mockReturnValue('{"ok":true,"target":"chooser"}')
    const share = vi.fn()
    const download = vi.fn()
    const outcome = await shareBillImage(fakeCanvas(), 'hoa-don-1.png', {
      nativePrint,
      printSettings: { mode: 'manual', app: 'aiyin' },
      toBase64: async () => 'QUJD',
      share,
      canShare: () => true,
      download,
    })
    expect(outcome).toBe('chooser')
    expect(nativePrint).toHaveBeenCalledWith('QUJD', 'hoa-don-1.png', 'manual', 'aiyin')
    expect(share).not.toHaveBeenCalled()
    expect(download).not.toHaveBeenCalled()
  })

  it('cầu nối native tự động mở app đã chọn → native', async () => {
    const nativePrint = vi.fn().mockReturnValue('{"ok":true,"target":"flashlabel"}')
    const outcome = await shareBillImage(fakeCanvas(), 'hoa-don-1.png', {
      nativePrint,
      printSettings: { mode: 'auto', app: 'flashlabel' },
      toBase64: async () => 'QUJD',
    })
    expect(outcome).toBe('native')
    expect(nativePrint).toHaveBeenCalledWith('QUJD', 'hoa-don-1.png', 'auto', 'flashlabel')
  })

  it('cầu nối native báo lỗi thì rơi về tải ảnh thay thế', async () => {
    const nativePrint = vi.fn().mockReturnValue('{"ok":false,"error":"Không mở được ứng dụng in."}')
    const download = vi.fn()
    const outcome = await shareBillImage(fakeCanvas(), 'hoa-don-1.png', {
      nativePrint,
      printSettings: { mode: 'manual', app: 'aiyin' },
      toBase64: async () => 'QUJD',
      download,
    })
    expect(outcome).toBe('downloaded')
    expect(download).toHaveBeenCalledTimes(1)
  })
})

describe('printOrderBill', () => {
  it('chia sẻ xong thì đánh dấu đã in và trả mốc in', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    const markPrinted = vi.fn().mockResolvedValue('2026-12-30T01:00:00Z')
    const result = await printOrderBill(ORDER, DEFAULT_BILL_TEMPLATE, {
      env: { share, canShare: () => true, download: vi.fn() },
      markPrinted,
    })
    expect(result).toEqual({ outcome: 'shared', printedAt: '2026-12-30T01:00:00Z' })
    expect(markPrinted).toHaveBeenCalledWith(42)
    expect(notifySuccess).toHaveBeenCalledWith(expect.stringContaining('#2512-005'))
    expect(notifyError).not.toHaveBeenCalled()
  })

  it('cầu nối native mở app tự động xong vẫn đánh dấu đã in và báo đúng app', async () => {
    const nativePrint = vi.fn().mockReturnValue('{"ok":true,"target":"flashlabel"}')
    const markPrinted = vi.fn().mockResolvedValue('2026-12-30T03:00:00Z')
    window.localStorage.setItem(PRINT_APP_STORAGE_KEY, 'flashlabel')
    fetchPrintMode.mockResolvedValue('auto')
    const result = await printOrderBill(ORDER, DEFAULT_BILL_TEMPLATE, {
      env: { nativePrint, toBase64: async () => 'QUJD' },
      markPrinted,
    })
    expect(result).toEqual({ outcome: 'native', printedAt: '2026-12-30T03:00:00Z' })
    expect(markPrinted).toHaveBeenCalledWith(42)
    expect(nativePrint).toHaveBeenCalledWith('QUJD', 'hoa-don-2512-005.png', 'auto', 'flashlabel')
    expect(notifySuccess).toHaveBeenCalledWith(expect.stringContaining('FlashLabel Pro'))
    expect(notifyError).not.toHaveBeenCalled()
  })

  it('tự động nhưng app chưa cài/không mở được → fallback bảng chia sẻ và báo bảng chia sẻ', async () => {
    const nativePrint = vi.fn().mockReturnValue('{"ok":true,"target":"chooser"}')
    const markPrinted = vi.fn().mockResolvedValue('2026-12-30T04:00:00Z')
    window.localStorage.setItem(PRINT_APP_STORAGE_KEY, 'hereprint')
    fetchPrintMode.mockResolvedValue('auto')
    const result = await printOrderBill(ORDER, DEFAULT_BILL_TEMPLATE, {
      env: { nativePrint, toBase64: async () => 'QUJD' },
      markPrinted,
    })
    expect(result).toEqual({ outcome: 'chooser', printedAt: '2026-12-30T04:00:00Z' })
    expect(nativePrint).toHaveBeenCalledWith('QUJD', 'hoa-don-2512-005.png', 'auto', 'hereprint')
    expect(notifySuccess).toHaveBeenCalledWith(expect.stringContaining('bảng chia sẻ'))
  })

  it('đọc print_mode DB lỗi → fallback thủ công (bảng chia sẻ)', async () => {
    fetchPrintMode.mockRejectedValueOnce(new Error('offline'))
    const nativePrint = vi.fn().mockReturnValue('{"ok":true,"target":"chooser"}')
    const result = await printOrderBill(ORDER, DEFAULT_BILL_TEMPLATE, {
      env: { nativePrint, toBase64: async () => 'QUJD' },
      markPrinted: async () => '2026-12-30T05:00:00Z',
    })
    expect(result.outcome).toBe('chooser')
    expect(nativePrint).toHaveBeenCalledWith('QUJD', 'hoa-don-2512-005.png', 'manual', 'aiyin')
  })

  it('huỷ bảng chia sẻ thì không đánh dấu đã in và không báo thành công', async () => {
    const abortError = Object.assign(new Error('cancelled'), { name: 'AbortError' })
    const share = vi.fn().mockRejectedValue(abortError)
    const markPrinted = vi.fn()
    const result = await printOrderBill(ORDER, DEFAULT_BILL_TEMPLATE, {
      env: { share, canShare: () => true, download: vi.fn() },
      markPrinted,
    })
    expect(result).toEqual({ outcome: 'cancelled', printedAt: null })
    expect(markPrinted).not.toHaveBeenCalled()
    expect(notifySuccess).not.toHaveBeenCalled()
    expect(notifyInfo).not.toHaveBeenCalled()
  })

  it('tải ảnh thay thế vẫn đánh dấu đã in và hướng dẫn mở ảnh', async () => {
    const download = vi.fn()
    const markPrinted = vi.fn().mockResolvedValue('2026-12-30T02:00:00Z')
    const result = await printOrderBill(ORDER, DEFAULT_BILL_TEMPLATE, {
      env: { share: vi.fn(), canShare: () => false, download },
      markPrinted,
    })
    expect(result).toEqual({ outcome: 'downloaded', printedAt: '2026-12-30T02:00:00Z' })
    expect(download).toHaveBeenCalledTimes(1)
    expect(notifyInfo).toHaveBeenCalledWith(expect.stringContaining('ứng dụng in'))
    expect(markPrinted).toHaveBeenCalledWith(42)
  })

  it('lỗi đánh dấu đã in chỉ báo lỗi, vẫn giữ kết quả đã chia sẻ', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    const markPrinted = vi.fn().mockRejectedValue(new Error('mạng lỗi'))
    const result = await printOrderBill(ORDER, DEFAULT_BILL_TEMPLATE, {
      env: { share, canShare: () => true, download: vi.fn() },
      markPrinted,
    })
    expect(result).toEqual({ outcome: 'shared', printedAt: null })
    expect(notifyError).toHaveBeenCalledWith(expect.stringContaining('chưa đánh dấu được'))
  })

  it('không tạo được ảnh thì báo lỗi và không đánh dấu đã in', async () => {
    renderBillToCanvas.mockImplementation(() => {
      throw new Error('no canvas')
    })
    const markPrinted = vi.fn()
    const result = await printOrderBill(ORDER, DEFAULT_BILL_TEMPLATE, { markPrinted })
    expect(result.outcome).toBe('error')
    expect(result.printedAt).toBeNull()
    expect(markPrinted).not.toHaveBeenCalled()
    expect(notifyError).toHaveBeenCalled()
  })
})
