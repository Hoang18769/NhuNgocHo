/** Chuyển mã/chuỗi lỗi Web Push thành thông báo tiếng Việt dễ hiểu cho người dùng. */
export function describePushError(error?: string): string {
  switch (error) {
    case 'PERMISSION_DENIED':
      return 'Bạn đã từ chối quyền thông báo. Có thể bật lại trong cài đặt trình duyệt.'
    case 'PERMISSION_NOT_GRANTED':
      return 'Trình duyệt chưa cấp quyền thông báo cho trang này.'
    case 'NOT_SUPPORTED':
      return 'Thiết bị này không hỗ trợ thông báo đẩy.'
    case 'VAPID_KEY_MISSING':
      return 'Không tải được cấu hình thông báo đẩy. Kiểm tra mạng rồi thử lại.'
    case 'LOGIN_REQUIRED':
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
    case 'NOT_ADMIN':
      return 'Tài khoản này không có quyền quản trị.'
  }

  if (error && /push service error|registration failed|aborterror/i.test(error)) {
    return 'Trình duyệt không kết nối được dịch vụ thông báo đẩy. Brave: bật "Use Google services for push messaging" trong brave://settings/privacy. Chrome/Edge: kiểm tra quyền thông báo của trình duyệt trong cài đặt Windows/Android, tắt VPN/chặn mạng rồi thử lại. Hoặc dùng Chrome/Edge.'
  }

  return error
    ? `Chưa bật được thông báo (${error.slice(0, 120)}). Vui lòng thử lại.`
    : 'Chưa bật được thông báo. Vui lòng thử lại.'
}
