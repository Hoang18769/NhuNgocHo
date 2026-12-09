/**
 * FR-15/BR-21, BR-22, BR-29: chọn khối nào của C-06 để hiển thị.
 *
 * Ba trạng thái con của `request` phải phân biệt rõ, không gộp thành "Đang chờ".
 * Tách khỏi component để test được quyết định hiển thị mà không cần render.
 */
export type ProposalState = {
  status: string
  deliveryFee: number
  adjustmentAmount: number
  awaitingCustomer: boolean
  customerConfirmedAt: string | null
}

export type ProposalView =
  /** Không có gì để hiện: đơn đã xong, hoặc quán chưa đề xuất gì. */
  | 'none'
  /** Quán đã đề xuất, khách chưa trả lời: đây là lúc duy nhất hiện 2 nút. */
  | 'awaiting'
  /** Khách đã đồng ý, đơn vẫn `request` chờ quán duyệt (BR-21). */
  | 'confirmed'
  /** Chờ quán duyệt, chưa có đề xuất nào. */
  | 'waiting_admin'

export function proposalView(order: ProposalState): ProposalView {
  // Đơn đã sang `new`/`completed`/`cancelled` thì không còn gì để phản hồi.
  if (order.status !== 'request') return 'none'

  const hasProposal = order.deliveryFee > 0 || order.adjustmentAmount !== 0

  // Phí 0 và điều chỉnh 0 không phải đề xuất.
  if (!hasProposal) return 'none'

  // BR-29: đã trả lời thì không hiện nút nữa, kể cả khi cờ awaiting còn sót.
  if (order.customerConfirmedAt) return 'confirmed'

  if (order.awaitingCustomer) return 'awaiting'

  return 'waiting_admin'
}
