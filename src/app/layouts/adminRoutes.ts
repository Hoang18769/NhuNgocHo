import type { LucideIcon } from 'lucide-react'
import {
  ChartColumn,
  ClipboardList,
  Database,
  Ellipsis,
  LayoutTemplate,
  ListChecks,
  MessageSquare,
  MessageSquareText,
  Plus,
  QrCode,
  Settings,
  Store,
  Tag,
  Users,
  UtensilsCrossed,
} from 'lucide-react'

export type AdminNavItem = {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
  /** Mục nhấn mạnh trên bottom nav (ví dụ “Bấm đơn” ở giữa). */
  accent?: boolean
}

/** Toàn bộ mục quản trị — dùng cho sidebar desktop. */
export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { to: '/admin', label: 'Đơn', icon: ClipboardList, end: true },
  { to: '/admin/order-entry', label: 'Bấm đơn', icon: Plus },
  { to: '/admin/products', label: 'Món', icon: UtensilsCrossed },
  { to: '/admin/categories', label: 'Danh mục', icon: Tag },
  { to: '/admin/variants', label: 'Nhóm lựa chọn', icon: ListChecks },
  { to: '/admin/templates', label: 'Mẫu lựa chọn', icon: LayoutTemplate },
  { to: '/admin/customers', label: 'Khách', icon: Users },
  { to: '/admin/chat', label: 'Chat', icon: MessageSquareText },
  { to: '/admin/stats', label: 'Thống kê', icon: ChartColumn },
  { to: '/admin/settings', label: 'Cấu hình', icon: Settings },
  { to: '/admin/database', label: 'CSDL', icon: Database },
  { to: '/admin/qr', label: 'QR', icon: QrCode },
  { to: '/admin/feedback', label: 'Góp ý', icon: MessageSquare },
]

/**
 * Bottom navigation quản trị trên điện thoại: 5 mục tính cả nút “Thêm”
 * (AdminLayout thêm nút này sau cùng). “Bấm đơn” nằm chính giữa (vị trí 3/5).
 * Mục còn lại gom vào "Thêm" (drawer).
 */
export const ADMIN_BOTTOM_NAV: AdminNavItem[] = [
  { to: '/admin', label: 'Đơn', icon: ClipboardList, end: true },
  { to: '/admin/products', label: 'Menu', icon: Store },
  { to: '/admin/order-entry', label: 'Bấm đơn', icon: Plus, accent: true },
  { to: '/admin/chat', label: 'Chat', icon: MessageSquareText },
]

export const ADMIN_MORE = {
  label: 'Thêm',
  icon: Ellipsis,
}

/** Các mục còn lại hiện trong drawer "Thêm" (mobile); mục đã ở bottom nav bị lọc bỏ. */
export const ADMIN_MORE_NAV: AdminNavItem[] = ADMIN_NAV_ITEMS.filter(
  (item) => !ADMIN_BOTTOM_NAV.some((bottom) => bottom.to === item.to),
)

/**
 * Tiêu đề của từng route, xác định ở tầng layout nên màn lỗi hay đang tải
 * vẫn có heading. Khớp cụ thể trước, tổng quát sau.
 */
const TITLE_RULES: { test: RegExp; title: string }[] = [
  { test: /^\/admin\/database(\/|$)/, title: 'Cơ sở dữ liệu' },
  { test: /^\/admin\/order-entry\/?$/, title: 'Bấm đơn nhanh' },
  { test: /^\/admin\/orders\/[^/]+$/, title: 'Chi tiết đơn' },
  { test: /^\/admin\/customers\/[^/]+$/, title: 'Chi tiết khách' },
  { test: /^\/admin\/products\/?$/, title: 'Quản lý món' },
  { test: /^\/admin\/categories\/?$/, title: 'Danh mục' },
  { test: /^\/admin\/variants\/?$/, title: 'Nhóm lựa chọn chung' },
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
