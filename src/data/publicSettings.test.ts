import { describe, expect, it } from 'vitest'
import { fillPaymentMessage, paymentQrIsReady } from './publicSettings'
import type { PublicSettings } from './publicSettings'

describe('fillPaymentMessage', () => {
  it('điền mã đơn và tổng tiền theo mẫu của quán', () => {
    expect(fillPaymentMessage('Đơn {code} - {total}đ', { code: '0812-001', total: 152000 })).toBe(
      'Đơn 0812-001 - 152.000đ',
    )
  })

  it('mẫu null dùng mẫu mặc định', () => {
    expect(fillPaymentMessage(null, { code: 'A1', total: 50000 })).toBe('Đơn A1 - 50.000đ')
  })

  it('mẫu rỗng cũng dùng mặc định, không ra chuỗi trống', () => {
    expect(fillPaymentMessage('   ', { code: 'A1', total: 50000 })).toBe('Đơn A1 - 50.000đ')
  })

  it('điền nhiều lần xuất hiện', () => {
    expect(fillPaymentMessage('{code}/{code} {total}', { code: 'X', total: 1000 })).toBe('X/X 1.000')
  })

  it('chỗ trống lạ giữ nguyên để quán thấy mẫu sai', () => {
    expect(fillPaymentMessage('Đơn {code} - {bank}', { code: 'A1', total: 1000 })).toBe(
      'Đơn A1 - {bank}',
    )
  })

  it('số tiền lớn có dấu chấm phân cách', () => {
    expect(fillPaymentMessage('{total}', { code: 'A', total: 1234567 })).toBe('1.234.567')
  })
})

describe('paymentQrIsReady', () => {
  const base: PublicSettings = {
    acceptingOrders: true,
    pausedUntil: null,
    waitDefaultMin: 20,
    paymentQrUrl: null,
    paymentMessageTemplate: null,
    shopLat: null,
    shopLng: null,
    deliveryMaxKm: 5,
    deliveryFreeRadiusKm: 2,
    deliveryFreeMinOrder: 50000,
    pickupMinLeadMin: 60,
    pickupMaxAdvanceHours: 24,
  }

  it('chưa có ảnh QR thì chưa sẵn sàng', () => {
    expect(paymentQrIsReady(base)).toBe(false)
  })

  it('có ảnh QR thì sẵn sàng', () => {
    expect(paymentQrIsReady({ ...base, paymentQrUrl: 'https://x/y.png' })).toBe(true)
  })
})
