import { describe, expect, it } from 'vitest'
import type { RpcErrorCode } from './errors'
import { friendlyErrorMessage, getRpcErrorCode, isRpcErrorCode, rpcErrorMessages } from './errors'

const ALL_CODES: RpcErrorCode[] = [
  'SHOP_CLOSED',
  'PAUSED',
  'SLOT_FULL',
  'SLOT_INVALID',
  'OUT_OF_RANGE',
  'LOGIN_REQUIRED',
  'ITEM_UNAVAILABLE',
  'CHOICE_INVALID',
  'PRICE_CHANGED',
  'NOT_FOUND',
  'EXPIRED',
]

describe('mã lỗi RPC', () => {
  it('nhận diện đủ 11 mã trong đặc tả', () => {
    for (const code of ALL_CODES) {
      expect(isRpcErrorCode(code)).toBe(true)
      expect(rpcErrorMessages[code]).toBeTruthy()
    }
  })

  it('không nhận diện mã lạ', () => {
    expect(isRpcErrorCode('SOMETHING_ELSE')).toBe(false)
    expect(isRpcErrorCode('shop_closed')).toBe(false)
  })

  it('lấy mã từ lỗi Supabase (message = mã)', () => {
    expect(getRpcErrorCode({ message: 'SLOT_FULL' })).toBe('SLOT_FULL')
    expect(getRpcErrorCode({ message: 'lỗi khác' })).toBeNull()
    expect(getRpcErrorCode(new Error('SHOP_CLOSED'))).toBe('SHOP_CLOSED')
    expect(getRpcErrorCode(null)).toBeNull()
  })

  it('trả câu tiếng Việt cho từng mã', () => {
    expect(friendlyErrorMessage({ message: 'SHOP_CLOSED' })).toContain('đóng cửa')
    expect(friendlyErrorMessage({ message: 'PRICE_CHANGED' })).toContain('giá')
    expect(friendlyErrorMessage({ message: 'OUT_OF_RANGE' })).toContain('phạm vi giao hàng')
  })

  it('có câu dự phòng cho lỗi không xác định', () => {
    expect(friendlyErrorMessage({ message: 'boom' })).toBe(
      'Có lỗi xảy ra. Bạn thử lại giúp quán nhé.',
    )
    expect(friendlyErrorMessage(undefined)).toBe('Có lỗi xảy ra. Bạn thử lại giúp quán nhé.')
  })
})
