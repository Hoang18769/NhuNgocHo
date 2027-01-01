import { describe, expect, it } from 'vitest'
import { computePrintPickerPlacement } from './printPickerLayout'

describe('computePrintPickerPlacement', () => {
  it('xòe 3 app trên cung phía trên điểm nhấn, Nhắn khách bên phải, X đỏ phía dưới', () => {
    const placement = computePrintPickerPlacement(180, 320, 360, 640)
    expect(placement.apps).toEqual([
      { key: 'aiyin', left: 97, top: 272 },
      { key: 'flashlabel', left: 180, top: 224 },
      { key: 'hereprint', left: 263, top: 272 },
    ])
    expect(placement.chat).toEqual({ left: 263, top: 368 })
    expect(placement.cancel).toEqual({ left: 180, top: 416 })
  })

  it('kẹp cụm nút trong màn hình khi nhấn sát mép', () => {
    const placement = computePrintPickerPlacement(2, 2, 360, 640)
    for (const app of placement.apps) {
      expect(app.left).toBeGreaterThanOrEqual(34)
      expect(app.left).toBeLessThanOrEqual(326)
      expect(app.top).toBeGreaterThanOrEqual(34)
      expect(app.top).toBeLessThanOrEqual(606)
    }
    expect(placement.chat.left).toBeGreaterThanOrEqual(34)
    expect(placement.chat.left).toBeLessThanOrEqual(326)
    expect(placement.chat.top).toBeGreaterThanOrEqual(34)
    expect(placement.chat.top).toBeLessThanOrEqual(606)
    expect(placement.cancel.left).toBeGreaterThanOrEqual(29)
    expect(placement.cancel.left).toBeLessThanOrEqual(331)
    expect(placement.cancel.top).toBeLessThanOrEqual(611)
  })
})
