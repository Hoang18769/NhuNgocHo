/** Route đổi PIN bắt buộc (Q-36 A) và các màn khách bị khoá khi còn `must_change_pin`. */
export const CHANGE_PIN_PATH = '/change-pin'

/** Trả true khi khách đang bị buộc đổi PIN và đang đứng ở màn khác. */
export function isPinChangeLocked(mustChangePin: boolean, pathname: string): boolean {
  return mustChangePin && pathname !== CHANGE_PIN_PATH
}
