export type AdminNavItem = {
  to: string
  label: string
  end?: boolean
}

/** Điều hướng quản trị. Dùng chung cho sidebar và bảng tiêu đề theo route. */
export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { to: '/admin', label: 'Đơn', end: true },
  { to: '/admin/products', label: 'Món' },
  { to: '/admin/categories', label: 'Danh mục' },
  { to: '/admin/templates', label: 'Mẫu lựa chọn' },
  { to: '/admin/customers', label: 'Khách' },
  { to: '/admin/chat', label: 'Chat' },
  { to: '/admin/feedback', label: 'Góp ý' },
  { to: '/admin/stats', label: 'Thống kê' },
  { to: '/admin/qr', label: 'QR' },
  { to: '/admin/settings', label: 'Cấu hình' },
  { to: '/admin/database', label: 'CSDL' },
]

/**
 * Tiêu đề của từng route, xác định ở tầng layout nên màn lỗi hay đang tải
 * vẫn có heading. Khớp cụ thể trước, tổng quát sau.
 */
const TITLE_RULES: { test: RegExp; title: string }[] = [
  { test: /^\/admin\/database(\/|$)/, title: 'Cơ sở dữ liệu' },
  { test: /^\/admin\/orders\/[^/]+$/, title: 'Chi tiết đơn' },
  { test: /^\/admin\/products\/?$/, title: 'Quản lý món' },
  { test: /^\/admin\/categories\/?$/, title: 'Danh mục' },
  { test: /^\/admin\/templates\/?$/, title: 'Mẫu lựa chọn' },
  { test: /^\/admin\/customers\/?$/, title: 'Khách' },
  { test: /^\/admin\/chat\/?$/, title: 'Chat với khách' },
  { test: /^\/admin\/feedback\/?$/, title: 'Góp ý' },
  { test: /^\/admin\/stats\/?$/, title: 'Thống kê' },
  { test: /^\/admin\/qr\/?$/, title: 'Mã QR quán' },
  { test: /^\/admin\/settings\/?$/, title: 'Cấu hình quán' },
  { test: /^\/admin\/?$/, title: 'Hàng đợi đơn' },
]

export function adminPageTitle(pathname: string): string {
  for (const rule of TITLE_RULES) {
    if (rule.test.test(pathname)) return rule.title
  }
  // Đường dẫn không khớp route nào: vẫn có heading rõ ràng.
  return 'Không tìm thấy trang'
}
