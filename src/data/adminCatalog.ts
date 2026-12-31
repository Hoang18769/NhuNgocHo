import type { Database } from '@/types/database'

/**
 * Danh mục bảng cho trang CSDL của quản lý quán (ngoài spec, chờ cấp QI-xx).
 *
 * Đọc: mọi bảng và view trong schema public (admin có policy `admin_all`).
 * Ghi: chỉ bảng menu và cấu hình. Bảng đơn/khách/chat chỉ đọc để giữ E-13
 * (mỗi chuyển trạng thái đơn phải qua RPC trong MỘT transaction) và S-12
 * (không xoá cứng dữ liệu đã có).
 */

export type KnownTableName =
  | keyof Database['public']['Tables']
  | keyof Database['public']['Views']

export type AdminTableDef = {
  name: KnownTableName
  label: string
  group: string
  /** Bảng ghi được trong trang này. */
  editable?: boolean
  /** Cột định danh dòng để sửa. */
  pk?: string[]
}

export const ADMIN_TABLE_GROUPS = [
  'Menu',
  'Cấu hình',
  'Đơn hàng',
  'Khách và liên hệ',
  'Hệ thống',
  'View',
] as const

export const ADMIN_TABLES: AdminTableDef[] = [
  // Menu
  { name: 'categories', label: 'Danh mục', group: 'Menu', editable: true, pk: ['id'] },
  { name: 'products', label: 'Món', group: 'Menu', editable: true, pk: ['id'] },
  { name: 'variant_groups', label: 'Nhóm lựa chọn', group: 'Menu', editable: true, pk: ['id'] },
  { name: 'variant_choices', label: 'Lựa chọn', group: 'Menu', editable: true, pk: ['id'] },
  { name: 'variant_templates', label: 'Mẫu lựa chọn', group: 'Menu', editable: true, pk: ['id'] },
  {
    name: 'variant_template_choices',
    label: 'Lựa chọn của mẫu',
    group: 'Menu',
    editable: true,
    pk: ['id'],
  },
  {
    name: 'product_topping_suggestions',
    label: 'Topping gợi ý',
    group: 'Menu',
    editable: true,
    pk: ['product_id', 'topping_id'],
  },

  // Cấu hình
  { name: 'shop_settings', label: 'Cấu hình quán', group: 'Cấu hình', editable: true, pk: ['key'] },
  { name: 'opening_hours', label: 'Giờ mở cửa', group: 'Cấu hình', editable: true, pk: ['id'] },
  { name: 'qr_codes', label: 'Token QR', group: 'Cấu hình', editable: true, pk: ['id'] },
  { name: 'tables', label: 'Bàn', group: 'Cấu hình', editable: true, pk: ['id'] },

  // Đơn hàng (chỉ đọc)
  { name: 'orders', label: 'Đơn', group: 'Đơn hàng' },
  { name: 'order_items', label: 'Dòng món', group: 'Đơn hàng' },
  { name: 'order_item_variants', label: 'Lựa chọn trong dòng', group: 'Đơn hàng' },
  { name: 'payments', label: 'Thanh toán', group: 'Đơn hàng' },
  { name: 'order_events', label: 'Lịch sử trạng thái', group: 'Đơn hàng' },
  { name: 'order_counters', label: 'Bộ đếm mã đơn', group: 'Đơn hàng' },

  // Khách và liên hệ (chỉ đọc)
  { name: 'customers', label: 'Khách', group: 'Khách và liên hệ' },
  { name: 'customer_addresses', label: 'Sổ địa chỉ', group: 'Khách và liên hệ' },
  { name: 'customer_favorites', label: 'Món yêu thích', group: 'Khách và liên hệ' },
  { name: 'notifications', label: 'Thông báo', group: 'Khách và liên hệ' },
  { name: 'push_subscriptions', label: 'Đăng ký push', group: 'Khách và liên hệ' },
  { name: 'reopen_watchers', label: 'Chờ quán mở lại', group: 'Khách và liên hệ' },
  { name: 'feedback', label: 'Góp ý', group: 'Khách và liên hệ' },
  { name: 'conversations', label: 'Hội thoại', group: 'Khách và liên hệ' },
  { name: 'messages', label: 'Tin nhắn', group: 'Khách và liên hệ' },
  { name: 'message_refs', label: 'Tham chiếu tin nhắn', group: 'Khách và liên hệ' },

  // Hệ thống (chỉ đọc)
  { name: 'admins', label: 'Tài khoản quản trị', group: 'Hệ thống' },
  { name: 'load_adjustments', label: 'Điều chỉnh tải', group: 'Hệ thống' },
  { name: 'menu_revision', label: 'Phiên bản menu', group: 'Hệ thống' },

  // View (chỉ đọc)
  { name: 'v_customer_summary', label: 'Tổng hợp khách', group: 'View' },
  { name: 'v_batchable_items', label: 'Món gộp được', group: 'View' },
  { name: 'v_public_settings', label: 'Cấu hình công khai', group: 'View' },
]

export const DEFAULT_TABLE = 'products' as const

export function findTable(name: string): AdminTableDef | undefined {
  return ADMIN_TABLES.find((table) => table.name === name)
}
