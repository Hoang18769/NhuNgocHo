import type { LucideIcon } from 'lucide-react'
import {
  CircleUser,
  Ellipsis,
  Heart,
  MessageSquareText,
  ReceiptText,
  Settings,
  UtensilsCrossed,
} from 'lucide-react'

export type NavItem = {
  to: string
  label: string
  icon: LucideIcon
  /** Mục cần đăng nhập: vãng lai bấm sẽ sang /login rồi quay lại. */
  requiresAuth?: boolean
  end?: boolean
}

/**
 * Điều hướng khách (ui-design §4.2). Bắt đầu từ Menu — không có mục Home.
 * Trang chủ `/` (C-01) vẫn tồn tại nhưng không nằm trên thanh điều hướng.
 * Mobile: 5 mục (4 mục đầu + More). Desktop: toàn bộ danh sách dưới dạng sidebar.
 */
export const CUSTOMER_PRIMARY_NAV: NavItem[] = [
  { to: '/menu', label: 'Menu', icon: UtensilsCrossed, end: false },
  { to: '/favorites', label: 'Yêu thích', icon: Heart, requiresAuth: true },
  { to: '/orders', label: 'Đơn hàng', icon: ReceiptText, requiresAuth: true },
  { to: '/account', label: 'Tài khoản', icon: CircleUser, requiresAuth: true },
]

/** Trang phụ mở từ "Thêm" trên mobile; desktop hiện thẳng trong sidebar. */
export const CUSTOMER_MORE_NAV: NavItem[] = [
  { to: '/chat', label: 'Chat', icon: MessageSquareText },
  { to: '/notifications', label: 'Thông báo', icon: ReceiptText },
  { to: '/feedback', label: 'Góp ý', icon: MessageSquareText },
  { to: '/settings', label: 'Cài đặt', icon: Settings },
]

export const CUSTOMER_MORE_ICON = Ellipsis

/** Toàn bộ mục cho sidebar desktop (mobile dùng primary + more). */
export const CUSTOMER_SIDEBAR_NAV: NavItem[] = [
  ...CUSTOMER_PRIMARY_NAV,
  ...CUSTOMER_MORE_NAV,
]

/** Mục đang active trong bottom nav: "more" khi ở một trang phụ. */
export function isMoreRoute(pathname: string): boolean {
  return CUSTOMER_MORE_NAV.some(
    (item) => pathname === item.to || pathname.startsWith(`${item.to}/`),
  )
}
