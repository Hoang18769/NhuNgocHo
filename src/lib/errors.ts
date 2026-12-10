/**
 * Mã lỗi RPC ổn định (chữ in hoa) theo đặc tả mục 3. Đây là nguồn duy nhất của
 * kiểu này; không khai lại ở nơi khác để tránh lệch với migration.
 */
export type RpcErrorCode =
  | 'SHOP_CLOSED'
  | 'PAUSED'
  | 'SLOT_FULL'
  | 'SLOT_INVALID'
  | 'OUT_OF_RANGE'
  | 'LOGIN_REQUIRED'
  | 'ITEM_UNAVAILABLE'
  | 'CHOICE_INVALID'
  | 'PRICE_CHANGED'
  | 'NOT_FOUND'
  | 'EXPIRED'
  | 'ALREADY_RESPONDED'
  | 'REASON_REQUIRED'
  | 'INVALID_STATE'
  | 'ACCOUNT_LOCKED'

/**
 * Câu tiếng Việt cho từng mã lỗi RPC (mục 3: "Lỗi trả mã ổn định (chữ in hoa)
 * để UI hiển thị thân thiện"). Không hiển thị nguyên văn lỗi Postgres cho khách.
 */
const MESSAGES: Record<RpcErrorCode, string> = {
  SHOP_CLOSED: 'Quán đang đóng cửa. Vui lòng quay lại trong giờ mở cửa.',
  PAUSED: 'Quán đang tạm ngưng nhận đơn. Bạn thử lại sau ít phút nhé.',
  SLOT_FULL: 'Khung giờ này đã nhận đủ đơn. Bạn chọn khung giờ khác nhé.',
  SLOT_INVALID: 'Khung giờ không hợp lệ, đã qua, hoặc quán đóng cửa lúc đó. Bạn chọn lại giúp quán nhé.',
  OUT_OF_RANGE: 'Địa chỉ nằm ngoài phạm vi giao hàng của quán.',
  LOGIN_REQUIRED: 'Vui lòng đăng nhập để tiếp tục.',
  ITEM_UNAVAILABLE: 'Có món vừa hết. Bạn kiểm tra lại giỏ hàng nhé.',
  CHOICE_INVALID: 'Lựa chọn món không còn hợp lệ. Bạn chọn lại giúp quán nhé.',
  PRICE_CHANGED: 'Giá món vừa được cập nhật. Bạn xem lại giá mới trước khi đặt nhé.',
  NOT_FOUND: 'Không tìm thấy đơn hàng.',
  EXPIRED: 'Đã hết hạn xác nhận cho đơn này.',
  ALREADY_RESPONDED: 'Bạn đã trả lời đề xuất này rồi.',
  REASON_REQUIRED: 'Vui lòng nhập lý do xin huỷ đơn.',
  INVALID_STATE: 'Đơn không ở trạng thái cho phép thao tác này.',
  ACCOUNT_LOCKED: 'Tài khoản tạm khoá do nhập sai PIN quá nhiều. Vui lòng thử lại sau 15 phút.',
}

const DEFAULT_MESSAGE = 'Có lỗi xảy ra. Bạn thử lại giúp quán nhé.'

export function isRpcErrorCode(value: string): value is RpcErrorCode {
  return Object.hasOwn(MESSAGES, value)
}

/** Lấy mã lỗi từ lỗi Supabase (RPC raise exception => message = mã). */
export function getRpcErrorCode(error: unknown): RpcErrorCode | null {
  if (typeof error !== 'object' || error === null) return null
  const candidate = (error as { message?: unknown }).message
  if (typeof candidate !== 'string') return null
  return isRpcErrorCode(candidate) ? candidate : null
}

/** Câu hiển thị cho người dùng, luôn là tiếng Việt. */
export function friendlyErrorMessage(error: unknown): string {
  const code = getRpcErrorCode(error)
  if (code) return MESSAGES[code]

  if (error instanceof Error && error.message && import.meta.env.DEV) {
    return `${DEFAULT_MESSAGE} (${error.message})`
  }

  return DEFAULT_MESSAGE
}

export const rpcErrorMessages = MESSAGES

/**
 * Lỗi đọc/ghi dữ liệu thành câu tiếng Việt. Người dùng không thấy chuỗi Postgres.
 * Mã lỗi RPC vẫn đi qua `friendlyErrorMessage` trước.
 */
export function friendlyDataError(error: unknown): string {
  const rpc = getRpcErrorCode(error)
  if (rpc) return MESSAGES[rpc]

  const raw = error instanceof Error ? error.message : String(error ?? '')
  if (/JWT|token|Unauthorized|401/i.test(raw)) {
    return 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.'
  }
  if (/permission denied|row-level security|42P01|42501/i.test(raw)) {
    return 'Bạn không có quyền với dữ liệu này. Kiểm tra lại đăng nhập quản trị.'
  }
  if (/duplicate key|unique|23505/i.test(raw)) {
    return 'Dữ liệu bị trùng với bản ghi đã có.'
  }
  if (/foreign key|violates.*constraint|23503/i.test(raw)) {
    return 'Dữ liệu đang được nơi khác dùng nên không thể lưu/xoá.'
  }
  if (/Failed to fetch|NetworkError|network/i.test(raw)) {
    return 'Mất kết nối mạng. Kiểm tra kết nối rồi thử lại.'
  }
  return DEFAULT_MESSAGE
}
