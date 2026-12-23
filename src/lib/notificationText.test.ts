import { describe, expect, it } from 'vitest'
import { adminNotificationTarget, customerNotificationTarget, notificationTitle } from './notificationText'

describe('notificationTitle', () => {
  it('dịch các loại thông báo khách sang tiếng Việt thân thiện', () => {
    expect(notificationTitle('request_approved')).toBe('Đơn đã được chấp nhận')
    expect(notificationTitle('order_cancelled')).toBe('Đơn đã bị huỷ')
    expect(notificationTitle('fee_quoted')).toBe('Quán đề xuất phí giao')
    expect(notificationTitle('price_change')).toBe('Quán điều chỉnh giá đơn')
    expect(notificationTitle('eta_extended')).toBe('Quán cộng thời gian')
    expect(notificationTitle('order_ready')).toBe('Đơn đã sẵn sàng')
    expect(notificationTitle('chat_reply')).toBe('Quán trả lời')
  })

  it('không hiện type thô khi gặp loại lạ', () => {
    expect(notificationTitle('some_unknown_type')).toBe('Thông báo')
    expect(notificationTitle(null)).toBe('Thông báo')
  })
})

describe('notificationTarget', () => {
  it('chat_reply mở trang chat, thông báo đơn mở danh sách đơn', () => {
    expect(customerNotificationTarget('chat_reply', null)).toBe('/chat')
    expect(customerNotificationTarget('order_ready', 12)).toBe('/orders')
    expect(customerNotificationTarget('order_ready', null)).toBe('/notifications')
  })

  it('mục tiêu của quán trỏ đúng trang admin', () => {
    expect(adminNotificationTarget('message', 5)).toBe('/admin/chat?c=5')
    expect(adminNotificationTarget('proposal', 12)).toBe('/admin/orders/12')
    expect(adminNotificationTarget('order')).toBe('/admin')
  })
})
