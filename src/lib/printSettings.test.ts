import { beforeEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_PRINT_APP,
  DEFAULT_PRINT_MODE,
  PRINT_APP_STORAGE_KEY,
  getPrintApp,
  parsePrintApp,
  parsePrintMode,
  printAppLabel,
  setPrintApp,
} from './printSettings'

beforeEach(() => {
  window.localStorage.clear()
})

describe('printSettings — hình thức in (D-73)', () => {
  it('mặc định thủ công và app Aiyin; parse dữ liệu lạ về mặc định', () => {
    expect(DEFAULT_PRINT_MODE).toBe('manual')
    expect(DEFAULT_PRINT_APP).toBe('aiyin')
    expect(parsePrintMode('manual')).toBe('manual')
    expect(parsePrintMode('auto')).toBe('auto')
    expect(parsePrintMode(null)).toBe('manual')
    expect(parsePrintMode('manual2')).toBe('manual')
    expect(parsePrintApp('flashlabel')).toBe('flashlabel')
    expect(parsePrintApp(' FLASHLABEL ')).toBe('flashlabel')
    expect(parsePrintApp('hereprint')).toBe('hereprint')
    expect(parsePrintApp('khac')).toBe('aiyin')
    expect(parsePrintApp(undefined)).toBe('aiyin')
    expect(printAppLabel('hereprint')).toBe('HerePrint')
  })

  it('lưu và đọc app đã chọn từ localStorage; khoá khác thì không nhận', () => {
    expect(getPrintApp()).toBe('aiyin')
    expect(setPrintApp('flashlabel')).toBe('flashlabel')
    expect(window.localStorage.getItem(PRINT_APP_STORAGE_KEY)).toBe('flashlabel')
    expect(getPrintApp()).toBe('flashlabel')
    expect(setPrintApp('hereprint')).toBe('hereprint')
    expect(getPrintApp()).toBe('hereprint')
    window.localStorage.setItem(PRINT_APP_STORAGE_KEY, 'khong-hop-le')
    expect(getPrintApp()).toBe('aiyin')
  })
})
