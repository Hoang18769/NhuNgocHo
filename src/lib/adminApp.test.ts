import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  checkAdminAppUpdate,
  clearAdminNativeSession,
  getAdminAppInfo,
  getAdminAutoPrintEnabled,
  getAdminNativeBridge,
  getAdminNativeSession,
  getAdminNotificationsEnabled,
  openAdminNotificationSettings,
  parseBridgeResult,
  saveBlob,
  sendAdminNativeSession,
  setAdminAutoPrintEnabled,
  setAdminNotificationsEnabled,
  vibrateDevice,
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
    expect(getAdminNotificationsEnabled()).toBe(false)
    expect(setAdminNotificationsEnabled(true)).toEqual({ ok: false, error: 'NOT_SUPPORTED' })
    expect(openAdminNotificationSettings()).toBe(false)
    expect(getAdminNativeSession()).toBeNull()
    expect(sendAdminNativeSession('https://x', 'k', 'a', 'r', 1)).toBe(false)
    expect(clearAdminNativeSession()).toBe(false)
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
    expect(parseBridgeResult('{"ok":true,"target":"chooser"}')).toEqual({
      ok: true,
      target: 'chooser',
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

  it('vibrateDevice ưu tiên bridge native rồi fallback navigator.vibrate', () => {
    const vibrate = vi.fn().mockReturnValue('{"ok":true}')
    window.NhuNgocHoAdmin = { vibrate }
    vibrateDevice(25)
    expect(vibrate).toHaveBeenCalledWith(25)
    delete window.NhuNgocHoAdmin
    const navVibrate = vi.fn()
    Object.defineProperty(navigator, 'vibrate', { value: navVibrate, configurable: true })
    try {
      vibrateDevice(300)
      expect(navVibrate).toHaveBeenCalledWith(200)
    } finally {
      delete (navigator as unknown as { vibrate?: unknown }).vibrate
    }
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

  it('công tắc thông báo native đọc/ghi và mở cài đặt thông báo', () => {
    const setNotificationsEnabled = vi
      .fn()
      .mockImplementation((value: boolean) => JSON.stringify({ ok: true, enabled: value }))
    const openNotificationSettings = vi.fn().mockReturnValue('{"ok":true}')
    window.NhuNgocHoAdmin = {
      getNotificationsEnabled: () => '{"ok":true,"enabled":false}',
      setNotificationsEnabled,
      openNotificationSettings,
    }
    expect(getAdminNotificationsEnabled()).toBe(false)
    expect(setAdminNotificationsEnabled(true)).toEqual({ ok: true, enabled: true })
    expect(setNotificationsEnabled).toHaveBeenLastCalledWith(true)
    window.NhuNgocHoAdmin.getNotificationsEnabled = () => '{"ok":true,"enabled":true}'
    expect(getAdminNotificationsEnabled()).toBe(true)
    expect(openAdminNotificationSettings()).toBe(true)
    expect(openNotificationSettings).toHaveBeenCalledTimes(1)
    expect(setAdminNotificationsEnabled(false)).toEqual({ ok: true, enabled: false })
  })

  it('đọc, gửi và xoá phiên native cho dịch vụ thông báo', () => {
    const setSession = vi.fn().mockReturnValue('{"ok":true}')
    const clearSession = vi.fn().mockReturnValue('{"ok":true}')
    window.NhuNgocHoAdmin = {
      getSession: () =>
        '{"ok":true,"accessToken":"tok.a.b","refreshToken":"ref-1","expiresAt":1234}',
      setSession,
      clearSession,
    }
    expect(getAdminNativeSession()).toEqual({
      accessToken: 'tok.a.b',
      refreshToken: 'ref-1',
      expiresAt: 1234,
    })
    expect(sendAdminNativeSession('https://x.supabase.co', 'sb_publishable_x', 'tok.a.b', 'ref-1', 99)).toBe(true)
    expect(setSession).toHaveBeenCalledWith(
      'https://x.supabase.co',
      'sb_publishable_x',
      'tok.a.b',
      'ref-1',
      '99',
    )
    expect(clearAdminNativeSession()).toBe(true)
    expect(clearSession).toHaveBeenCalledTimes(1)
    window.NhuNgocHoAdmin.getSession = () => '{"ok":false}'
    expect(getAdminNativeSession()).toBeNull()
  })
})
