// Nhãn thân thiện cho từng loại thông báo (FR-20/BR-56).
// Dùng chung cho C-13, panel chuông và toast in-app để không hiện `type` thô.

export type NotificationKind =
  | 'request_approved'
  | 'order_cancelled'
  | 'fee_quoted'
  | 'price_change'
  | 'proposal'
  | 'eta_extended'
  | 'order_ready'
  | 'chat_reply'
  | 'order_new'
  | 'proposal_response'
  | string

const TITLES: Record<string, string> = {
  request_approved: 'Đơn đã được chấp nhận',
  order_cancelled: 'Đơn đã bị huỷ',
  fee_quoted: 'Quán đề xuất phí giao',
  price_change: 'Quán điều chỉnh giá đơn',
  proposal: 'Quán gửi đề xuất',
  eta_extended: 'Quán cộng thời gian',
  order_ready: 'Đơn đã sẵn sàng',
  chat_reply: 'Quán trả lời',
  order_new: 'Đơn mới',
  message_new: 'Tin nhắn mới',
  conversation_new: 'Hội thoại mới',
  proposal_accepted: 'Khách đồng ý đề xuất',
  proposal_rejected: 'Khách từ chối đề xuất',
  reminder: 'Nhắc đơn chưa duyệt',
}

export function notificationTitle(type: NotificationKind | null | undefined): string {
  if (!type) return 'Thông báo'
  const exact = TITLES[type]
  if (exact) return exact
  if (type.includes('ready')) return 'Đơn đã sẵn sàng'
  if (type.includes('cancel')) return 'Đơn đã bị huỷ'
  if (type.includes('offer') || type.includes('fee')) return 'Quán đề xuất phí giao'
  if (type.includes('price')) return 'Quán điều chỉnh giá đơn'
  if (type.includes('chat')) return 'Quán trả lời'
  return 'Thông báo'
}

/** Đường dẫn mở khi bấm vào thông báo của khách. */
export function customerNotificationTarget(
  type: NotificationKind | null | undefined,
  orderId?: number | null,
): string {
  if (type === 'chat_reply') return '/chat'
  if (orderId) return '/orders'
  return '/notifications'
}

/** Đường dẫn mở khi bấm vào thông báo của quán. */
export function adminNotificationTarget(kind: 'order' | 'message' | 'conversation' | 'proposal', id?: number | null): string {
  if (kind === 'message' && id) return `/admin/chat?c=${id}`
  if (kind === 'conversation') return '/admin/chat'
  if (kind === 'proposal' && id) return `/admin/orders/${id}`
  return '/admin'
}
