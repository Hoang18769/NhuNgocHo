/**
 * Cầu nối tới vỏ ứng dụng Android của trang quản trị (H-08 hướng A, D-68).
 * Khi mở bằng trình duyệt/PWA, `window.NhuNgocHoAdmin` không tồn tại và mọi
 * helper tự rơi về cách web thường.
 */

export type AdminNativeBridge = {
  printBillPng?: (base64: string, fileName: string) => string | boolean
  printBillPngTo?: (
    base64: string,
    fileName: string,
    mode: string,
    appKey: string,
  ) => string | boolean
  saveFileBase64?: (base64: string, fileName: string, mime: string) => string | boolean
  getAppInfo?: () => string
  checkUpdate?: () => string | boolean
  vibrate?: (milliseconds: number) => string | boolean
  getAutoPrintEnabled?: () => string | boolean
  setAutoPrintEnabled?: (enabled: boolean) => string | boolean
  getNotificationsEnabled?: () => string | boolean
  setNotificationsEnabled?: (enabled: boolean) => string | boolean
  openNotificationSettings?: () => string | boolean
  setSession?: (
    url: string,
    apiKey: string,
    accessToken: string,
    refreshToken: string,
    expiresAt: string,
  ) => string | boolean
  getSession?: () => string
  clearSession?: () => string | boolean
}

declare global {
  interface Window {
    NhuNgocHoAdmin?: AdminNativeBridge
  }
}

export type AdminBridgeResult = {
  ok: boolean
  error?: string
  path?: string
  enabled?: boolean
  target?: string
}

export type AdminAppInfo = {
  versionCode: number
  versionName: string
  platform?: string
}

export function getAdminNativeBridge(): AdminNativeBridge | undefined {
  if (typeof window === 'undefined') return undefined
  const bridge = window.NhuNgocHoAdmin
  if (!bridge || typeof bridge !== 'object') return undefined
  return bridge
}

export function parseBridgeResult(value: unknown): AdminBridgeResult {
  if (typeof value === 'boolean') return { ok: value }
  let parsed: unknown = value
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value)
    } catch {
      return { ok: false }
    }
  }
  if (parsed && typeof parsed === 'object') {
    const record = parsed as {
      ok?: unknown
      error?: unknown
      path?: unknown
      enabled?: unknown
      target?: unknown
    }
    const result: AdminBridgeResult = {
      ok: Boolean(record.ok),
      error: typeof record.error === 'string' ? record.error : undefined,
      path: typeof record.path === 'string' ? record.path : undefined,
    }
    if (typeof record.enabled === 'boolean') result.enabled = record.enabled
    if (typeof record.target === 'string') result.target = record.target
    return result
  }
  return { ok: false }
}

export function getAdminAppInfo(): AdminAppInfo | null {
  const bridge = getAdminNativeBridge()
  if (!bridge || typeof bridge.getAppInfo !== 'function') return null
  try {
    const parsed = JSON.parse(bridge.getAppInfo()) as Partial<AdminAppInfo>
    const versionCode = Number(parsed.versionCode)
    if (!Number.isFinite(versionCode) || versionCode <= 0) return null
    return {
      versionCode,
      versionName: typeof parsed.versionName === 'string' ? parsed.versionName : String(versionCode),
      platform: typeof parsed.platform === 'string' ? parsed.platform : undefined,
    }
  } catch {
    return null
  }
}

/** Gọi native kiểm tra cập nhật APK (OTA). Trả false nếu không chạy trong app Android. */
export function checkAdminAppUpdate(): boolean {
  const bridge = getAdminNativeBridge()
  if (!bridge || typeof bridge.checkUpdate !== 'function') return false
  try {
    return parseBridgeResult(bridge.checkUpdate()).ok
  } catch {
    return false
  }
}

/** Rung nhẹ phản hồi khi giữ/kéo (native ưu tiên; trình duyệt dùng navigator.vibrate). */
export function vibrateDevice(milliseconds: number): void {
  const duration = Math.max(1, Math.min(200, Math.round(milliseconds)))
  const bridge = getAdminNativeBridge()
  if (bridge && typeof bridge.vibrate === 'function') {
    try {
      if (parseBridgeResult(bridge.vibrate(duration)).ok) return
    } catch {
      // Rơi về navigator.vibrate.
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(duration)
    } catch {
      // Bỏ qua.
    }
  }
}

/** Công tắc tự động in trong Aiyin (mặc định tắt; lưu trong SharedPreferences của app). */
export function getAdminAutoPrintEnabled(): boolean {
  const bridge = getAdminNativeBridge()
  if (!bridge || typeof bridge.getAutoPrintEnabled !== 'function') return false
  try {
    const result = parseBridgeResult(bridge.getAutoPrintEnabled())
    return result.ok && result.enabled === true
  } catch {
    return false
  }
}

export function setAdminAutoPrintEnabled(enabled: boolean): boolean {
  const bridge = getAdminNativeBridge()
  if (!bridge || typeof bridge.setAutoPrintEnabled !== 'function') return false
  try {
    const result = parseBridgeResult(bridge.setAutoPrintEnabled(enabled))
    return result.ok && result.enabled === enabled
  } catch {
    return false
  }
}

/** Công tắc thông báo đơn mới & tin nhắn khách trong APK (mặc định tắt). */
export function getAdminNotificationsEnabled(): boolean {
  const bridge = getAdminNativeBridge()
  if (!bridge || typeof bridge.getNotificationsEnabled !== 'function') return false
  try {
    const result = parseBridgeResult(bridge.getNotificationsEnabled())
    return result.ok && result.enabled === true
  } catch {
    return false
  }
}

export function setAdminNotificationsEnabled(enabled: boolean): AdminBridgeResult {
  const bridge = getAdminNativeBridge()
  if (!bridge || typeof bridge.setNotificationsEnabled !== 'function') {
    return { ok: false, error: 'NOT_SUPPORTED' }
  }
  try {
    return parseBridgeResult(bridge.setNotificationsEnabled(enabled))
  } catch {
    return { ok: false }
  }
}

export function openAdminNotificationSettings(): boolean {
  const bridge = getAdminNativeBridge()
  if (!bridge || typeof bridge.openNotificationSettings !== 'function') return false
  try {
    return parseBridgeResult(bridge.openNotificationSettings()).ok
  } catch {
    return false
  }
}

export type AdminNativeSession = {
  accessToken: string
  refreshToken: string
  expiresAt: number
}

/** Đọc phiên admin mà dịch vụ thông báo native đang lưu (có thể mới hơn localStorage). */
export function getAdminNativeSession(): AdminNativeSession | null {
  const bridge = getAdminNativeBridge()
  if (!bridge || typeof bridge.getSession !== 'function') return null
  try {
    const raw = JSON.parse(bridge.getSession()) as {
      ok?: boolean
      accessToken?: unknown
      refreshToken?: unknown
      expiresAt?: unknown
    }
    if (!raw?.ok || typeof raw.accessToken !== 'string' || !raw.accessToken) return null
    const expiresAt = Number(raw.expiresAt)
    return {
      accessToken: raw.accessToken,
      refreshToken: typeof raw.refreshToken === 'string' ? raw.refreshToken : '',
      expiresAt: Number.isFinite(expiresAt) ? expiresAt : 0,
    }
  } catch {
    return null
  }
}

export function sendAdminNativeSession(
  url: string,
  apiKey: string,
  accessToken: string,
  refreshToken: string,
  expiresAt: number,
): boolean {
  const bridge = getAdminNativeBridge()
  if (!bridge || typeof bridge.setSession !== 'function') return false
  try {
    return parseBridgeResult(
      bridge.setSession(
        url,
        apiKey,
        accessToken,
        refreshToken,
        String(Math.floor(Number.isFinite(expiresAt) ? expiresAt : 0)),
      ),
    ).ok
  } catch {
    return false
  }
}

export function clearAdminNativeSession(): boolean {
  const bridge = getAdminNativeBridge()
  if (!bridge || typeof bridge.clearSession !== 'function') return false
  try {
    return parseBridgeResult(bridge.clearSession()).ok
  } catch {
    return false
  }
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error ?? new Error('READ_FAILED'))
    reader.onload = () => {
      const result = String(reader.result ?? '')
      const comma = result.indexOf(',')
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.readAsDataURL(blob)
  })
}

export function downloadBlobInBrowser(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export type SaveBlobOutcome = 'native' | 'downloaded'

/**
 * Lưu tệp về máy: trong app Android ghi vào Download/NhuNgocHo qua cầu nối
 * native (MediaStore), còn lại tải bằng thẻ <a download> như web thường.
 */
export async function saveBlob(blob: Blob, fileName: string): Promise<SaveBlobOutcome> {
  const bridge = getAdminNativeBridge()
  if (bridge && typeof bridge.saveFileBase64 === 'function') {
    try {
      const base64 = await blobToBase64(blob)
      const result = parseBridgeResult(
        bridge.saveFileBase64(base64, fileName, blob.type || 'application/octet-stream'),
      )
      if (result.ok) return 'native'
    } catch {
      // Cầu nối lỗi → rơi về tải bằng trình duyệt.
    }
  }
  downloadBlobInBrowser(blob, fileName)
  return 'downloaded'
}
