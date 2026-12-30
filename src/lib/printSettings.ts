export type PrintMode = 'manual' | 'auto'

export type PrintAppKey = 'aiyin' | 'flashlabel' | 'hereprint'

export const PRINT_APPS: readonly { key: PrintAppKey; label: string }[] = [
  { key: 'aiyin', label: 'Aiyin' },
  { key: 'flashlabel', label: 'FlashLabel Pro' },
  { key: 'hereprint', label: 'HerePrint' },
]

export const DEFAULT_PRINT_MODE: PrintMode = 'manual'
export const DEFAULT_PRINT_APP: PrintAppKey = 'aiyin'

/** Khoá localStorage chỉ lưu app in đã chọn (hình thức in lưu trong DB `print_mode`). */
export const PRINT_APP_STORAGE_KEY = 'nhungocho.printApp.v1'

export function parsePrintMode(value: unknown): PrintMode {
  return value === 'auto' ? 'auto' : DEFAULT_PRINT_MODE
}

export function parsePrintApp(value: unknown): PrintAppKey {
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase()
    if (PRINT_APPS.some((app) => app.key === normalized)) {
      return normalized as PrintAppKey
    }
  }
  return DEFAULT_PRINT_APP
}

export function printAppLabel(key: PrintAppKey): string {
  return PRINT_APPS.find((app) => app.key === key)?.label ?? 'Aiyin'
}

export function getPrintApp(): PrintAppKey {
  if (typeof window === 'undefined') return DEFAULT_PRINT_APP
  try {
    return parsePrintApp(window.localStorage.getItem(PRINT_APP_STORAGE_KEY))
  } catch {
    return DEFAULT_PRINT_APP
  }
}

export function setPrintApp(app: PrintAppKey): PrintAppKey {
  const parsed = parsePrintApp(app)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PRINT_APP_STORAGE_KEY, parsed)
    } catch {
      // Bộ nhớ bị chặn: vẫn trả lựa chọn trong phiên hiện tại.
    }
  }
  return parsed
}
