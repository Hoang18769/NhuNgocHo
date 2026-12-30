import { parseBillTemplate, type BillTemplate } from '@/lib/billTemplate'
import { parsePrintMode, type PrintMode } from '@/lib/printSettings'
import { supabase } from '@/lib/supabase'
import type { Database, Json } from '@/types/database'

export type SettingRow = Database['public']['Tables']['shop_settings']['Row']
export type OpeningHour = Database['public']['Tables']['opening_hours']['Row']

export type SettingKind = 'number' | 'boolean' | 'text' | 'longtext'

export type SettingField = {
  key: string
  label: string
  kind: SettingKind
  /** Đơn vị hiện sau ô nhập. */
  unit?: string
  /** Chặn giá trị nhỏ hơn (bỏ trống nếu cho phép âm, ví dụ toạ độ). */
  min?: number
  step?: number
  /** Cho phép để trống = null (chưa đặt). */
  nullable?: boolean
  /** Thay đổi rủi ro cần xác nhận trước khi lưu. */
  risky?: boolean
}

export type SettingGroup = {
  title: string
  fields: SettingField[]
}

/**
 * Nhóm ô cấu hình theo A-08. Mô tả từng ô lấy từ cột `description` trong DB,
 * không chép lại ở đây.
 */
export const SETTING_GROUPS: SettingGroup[] = [
  {
    title: 'Tạm ngưng',
    fields: [
      { key: 'accepting_orders', label: 'Đang nhận đơn', kind: 'boolean', risky: true },
      { key: 'pause_default_min', label: 'Tạm ngưng mặc định', kind: 'number', unit: 'phút', min: 1 },
      { key: 'auto_reset_sold_out', label: 'Tự bật lại món hết hàng mỗi sáng', kind: 'boolean' },
    ],
  },
  {
    title: 'Thời gian chờ',
    fields: [
      { key: 'wait_default_min', label: 'Thời gian chờ mặc định', kind: 'number', unit: 'phút', min: 0 },
      { key: 'eta_quick_add_min', label: 'Nút cộng nhanh thời gian chờ', kind: 'number', unit: 'phút', min: 1 },
    ],
  },
  {
    title: 'Tải',
    fields: [
      { key: 'max_active_orders', label: 'Số đơn đang làm tối đa mỗi khung giờ', kind: 'number', min: 1 },
      { key: 'load_window_min', label: 'Độ dài khung giờ tính tải', kind: 'number', unit: 'phút', min: 1 },
    ],
  },
  {
    title: 'Request',
    fields: [
      { key: 'request_timeout_min', label: 'Hạn quán duyệt request', kind: 'number', unit: 'phút', min: 1 },
      { key: 'customer_confirm_timeout_min', label: 'Hạn khách xác nhận phí/giá', kind: 'number', unit: 'phút', min: 1 },
      { key: 'request_reminder_every_min', label: 'Nhắc admin đơn chưa duyệt mỗi', kind: 'number', unit: 'phút', min: 1 },
    ],
  },
  {
    title: 'Huỷ',
    fields: [
      { key: 'cancel_late_threshold_min', label: 'Cờ huỷ muộn khi xin huỷ trong', kind: 'number', unit: 'phút', min: 0 },
    ],
  },
  {
    title: 'Giao hàng',
    fields: [
      { key: 'delivery_min_order', label: 'Đơn tối thiểu cho giao đi', kind: 'number', unit: 'đ', min: 0 },
      { key: 'delivery_free_min_order', label: 'Giá trị đơn được miễn phí ship', kind: 'number', unit: 'đ', min: 0 },
      { key: 'delivery_free_radius_km', label: 'Bán kính miễn phí ship', kind: 'number', unit: 'km', min: 0, step: 0.1 },
      { key: 'delivery_max_km', label: 'Khoảng cách giao tối đa', kind: 'number', unit: 'km', min: 0, step: 0.1 },
      { key: 'ship_fee_per_km', label: 'Gợi ý phí ship mỗi km', kind: 'number', unit: 'đ/km', min: 0 },
      { key: 'shop_lat', label: 'Vĩ độ quán', kind: 'number', step: 0.000001, nullable: true },
      { key: 'shop_lng', label: 'Kinh độ quán', kind: 'number', step: 0.000001, nullable: true },
      { key: 'messenger_url', label: 'Link Messenger của quán', kind: 'text', nullable: true },
    ],
  },
  {
    title: 'Pickup',
    fields: [
      { key: 'pickup_min_order', label: 'Đơn tối thiểu cho pickup hẹn giờ', kind: 'number', unit: 'đ', min: 0 },
      { key: 'pickup_min_lead_min', label: 'Hẹn giờ pickup cách hiện tại ít nhất', kind: 'number', unit: 'phút', min: 0 },
      { key: 'pickup_max_advance_hours', label: 'Hẹn giờ pickup tối đa trước', kind: 'number', unit: 'giờ', min: 1 },
    ],
  },
  {
    title: 'Thanh toán',
    fields: [
      { key: 'payment_qr_image_url', label: 'Ảnh QR MoMo', kind: 'text', nullable: true, risky: true },
      { key: 'payment_message_template', label: 'Lời nhắn sẵn khi chuyển khoản', kind: 'longtext', nullable: true },
    ],
  },
]

export async function fetchShopSettings(): Promise<SettingRow[]> {
  const { data, error } = await supabase.from('shop_settings').select('*').order('key')
  if (error) throw new Error(error.message)
  return data ?? []
}

/** Ghi một giá trị jsonb; `value` là JSON thật (số, chuỗi, boolean hoặc null). */
export async function saveSettingValue(key: string, value: Json): Promise<void> {
  const { error } = await supabase
    .from('shop_settings')
    .update({ value: value as NonNullable<Json>, updated_at: new Date().toISOString() })
    .eq('key', key)
  if (error) throw new Error(error.message)
}

/** Khoá `shop_settings` lưu mẫu hoá đơn in (FR-51). */
export const BILL_TEMPLATE_KEY = 'bill_template'

/** A-03/A-02/A-16 đọc trước khi bấm in; thiếu khoá thì dùng mẫu mặc định. */
export async function fetchBillTemplate(): Promise<BillTemplate> {
  const { data, error } = await supabase
    .from('shop_settings')
    .select('value')
    .eq('key', BILL_TEMPLATE_KEY)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return parseBillTemplate(data?.value)
}

/** A-08 lưu mẫu hoá đơn (upsert để chạy cả khi khoá chưa có trong DB). */
export async function saveBillTemplate(template: BillTemplate): Promise<void> {
  const value = parseBillTemplate(template) as unknown as NonNullable<Json>
  const { error } = await supabase
    .from('shop_settings')
    .upsert(
      { key: BILL_TEMPLATE_KEY, value, updated_at: new Date().toISOString() },
      { onConflict: 'key' },
    )
  if (error) throw new Error(error.message)
}

/** Khoá `shop_settings` lưu hình thức in hoá đơn (D-73): manual (bảng chia sẻ) hoặc auto. */
export const PRINT_MODE_KEY = 'print_mode'

/** Đọc hình thức in từ DB; thiếu khoá hoặc sai kiểu thì mặc định thủ công. */
export async function fetchPrintMode(): Promise<PrintMode> {
  const { data, error } = await supabase
    .from('shop_settings')
    .select('value')
    .eq('key', PRINT_MODE_KEY)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return parsePrintMode(data?.value)
}

/** A-08 lưu hình thức in (upsert để chạy cả khi khoá chưa có trong DB). */
export async function savePrintMode(mode: PrintMode): Promise<void> {
  const value = parsePrintMode(mode) as NonNullable<Json>
  const { error } = await supabase
    .from('shop_settings')
    .upsert(
      {
        key: PRINT_MODE_KEY,
        value,
        description:
          'Hình thức in hoá đơn: manual = hiển thị bảng chia sẻ (mặc định), auto = tự mở app in đã chọn trên thiết bị (lựa chọn app lưu localStorage); không mở được thì quay về bảng chia sẻ.',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' },
    )
  if (error) throw new Error(error.message)
}

export async function fetchOpeningHours(): Promise<OpeningHour[]> {
  const { data, error } = await supabase
    .from('opening_hours')
    .select('*')
    .order('dow')
  if (error) throw new Error(error.message)
  return data ?? []
}

export async function saveOpeningHour(
  id: number,
  openTime: string,
  closeTime: string,
): Promise<void> {
  const { error } = await supabase
    .from('opening_hours')
    .update({ open_time: openTime, close_time: closeTime })
    .eq('id', id)
  if (error) throw new Error(error.message)
}
