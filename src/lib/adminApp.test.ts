import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  checkAdminAppUpdate,
  getAdminAppInfo,
  getAdminAutoPrintEnabled,
  getAdminNativeBridge,
  parseBridgeResult,
  saveBlob,
  setAdminAutoPrintEnabled,
} from './adminApp'

beforeEach(() => {
  vi.restoreAllMocks()
  delete window.NhuNgocHoAdmin
})

describe('adminApp bridge helper', () => {
  it('không có cầu nối thì trả undefined/null/false', () => {
    expect(getAdminNativeBridge()).toBeUndefined()
    expect(getAdminAppInfo()).toBeNull()
    expect(checkAdminAppUpdate()).toBe(false)
    expect(getAdminAutoPrintEnabled()).toBe(false)
    expect(setAdminAutoPrintEnabled(true)).toBe(false)
  })

  it('parseBridgeResult đọc được boolean, chuỗi JSON và object', () => {
    expect(parseBridgeResult(true)).toEqual({ ok: true })
    expect(parseBridgeResult('{"ok":true,"path":"Download/NhuNgocHo/a.csv"}')).toEqual({
      ok: true,
      path: 'Download/NhuNgocHo/a.csv',
    })
    expect(parseBridgeResult('{"ok":false,"error":"lỗi"}')).toEqual({
      ok: false,
      error: 'lỗi',
    })
    expect(parseBridgeResult('không phải json')).toEqual({ ok: false })
  })

  it('saveBlob dùng cầu nối native khi có và trả base64 đúng', async () => {
    const saveFileBase64 = vi.fn().mockReturnValue('{"ok":true,"path":"Download/NhuNgocHo/a.csv"}')
    window.NhuNgocHoAdmin = { saveFileBase64 }
    const blob = new Blob(['a,b'], { type: 'text/csv' })
    const outcome = await saveBlob(blob, 'a.csv')
    expect(outcome).toBe('native')
    expect(saveFileBase64).toHaveBeenCalledTimes(1)
    const [base64, fileName, mime] = saveFileBase64.mock.calls[0] ?? []
    expect(base64).toBe('YSxi')
    expect(fileName).toBe('a.csv')
    expect(mime).toBe('text/csv')
  })

  it('saveBlob rơi về tải trình duyệt khi cầu nối báo lỗi', async () => {
    window.NhuNgocHoAdmin = { saveFileBase64: vi.fn().mockReturnValue('{"ok":false,"error":"x"}') }
    const createObjectURL = vi.fn().mockReturnValue('blob:test')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }))
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const outcome = await saveBlob(new Blob(['x'], { type: 'text/csv' }), 'b.csv')
    expect(outcome).toBe('downloaded')
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('getAdminAppInfo và checkAdminAppUpdate đọc kết quả native', () => {
    const checkUpdate = vi.fn().mockReturnValue('{"ok":true}')
    window.NhuNgocHoAdmin = {
      getAppInfo: () => '{"versionCode":3,"versionName":"1.0.2","platform":"android"}',
      checkUpdate,
    }
    expect(getAdminAppInfo()).toEqual({
      versionCode: 3,
      versionName: '1.0.2',
      platform: 'android',
    })
    expect(checkAdminAppUpdate()).toBe(true)
    expect(checkUpdate).toHaveBeenCalledTimes(1)
  })

  it('công tắc tự động in trong Aiyin đọc/ghi qua native và mặc định tắt', () => {
    const setAutoPrintEnabled = vi
      .fn()
      .mockImplementation((value: boolean) => JSON.stringify({ ok: true, enabled: value }))
    window.NhuNgocHoAdmin = {
      getAutoPrintEnabled: () => '{"ok":true,"enabled":false}',
      setAutoPrintEnabled,
    }
    expect(getAdminAutoPrintEnabled()).toBe(false)
    expect(setAdminAutoPrintEnabled(true)).toBe(true)
    expect(setAutoPrintEnabled).toHaveBeenLastCalledWith(true)
    window.NhuNgocHoAdmin.getAutoPrintEnabled = () => '{"ok":true,"enabled":true}'
    expect(getAdminAutoPrintEnabled()).toBe(true)
    expect(setAdminAutoPrintEnabled(false)).toBe(true)
    expect(setAutoPrintEnabled).toHaveBeenLastCalledWith(false)
    expect(parseBridgeResult('{"ok":true,"enabled":true}')).toEqual({ ok: true, enabled: true })
  })
})
