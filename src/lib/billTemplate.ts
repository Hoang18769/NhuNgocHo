/**
 * Mẫu hoá đơn in (FR-51, D-67): thông tin quán, thứ tự khối, kích thước.
 * Lưu ở `shop_settings` khoá `bill_template`; đọc/sửa ở A-08.
 */

export type BillSize = 'small' | 'medium' | 'large'

export const BILL_SIZES: readonly BillSize[] = ['small', 'medium', 'large']

export const BILL_SIZE_LABELS: Record<BillSize, string> = {
  small: 'Nhỏ',
  medium: 'Vừa',
  large: 'Lớn',
}

export type BillSectionId =
  | 'header'
  | 'order'
  | 'customer'
  | 'items'
  | 'totals'
  | 'payment'
  | 'note'
  | 'footer'

export const BILL_SECTIONS: readonly { id: BillSectionId; label: string }[] = [
  { id: 'header', label: 'Thông tin quán' },
  { id: 'order', label: 'Mã đơn, giờ đặt, loại đơn' },
  { id: 'customer', label: 'Khách hàng và giao hàng' },
  { id: 'items', label: 'Danh sách món' },
  { id: 'totals', label: 'Tạm tính, phí ship, tổng' },
  { id: 'payment', label: 'Hình thức thanh toán' },
  { id: 'note', label: 'Ghi chú khách' },
  { id: 'footer', label: 'Lời cảm ơn cuối bill' },
]

const DEFAULT_SECTIONS: BillSectionId[] = BILL_SECTIONS.map((section) => section.id)

export type BillTemplate = {
  shopName: string
  shopAddress: string
  shopPhone: string
  footer: string
  size: BillSize
  sections: BillSectionId[]
  /** Các khối đang ẩn (vẫn giữ vị trí trong `sections` để bật lại đúng chỗ). */
  hidden: BillSectionId[]
}

export const DEFAULT_BILL_TEMPLATE: BillTemplate = {
  shopName: 'Như Ngọc Hồ',
  shopAddress: '',
  shopPhone: '',
  footer: 'Cảm ơn quý khách!',
  size: 'medium',
  sections: [...DEFAULT_SECTIONS],
  hidden: [],
}

const SECTION_IDS = new Set<string>(DEFAULT_SECTIONS)

function readString(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback
}

/**
 * Đọc giá trị jsonb bất kỳ thành mẫu hoá đơn hợp lệ: thiếu/sai kiểu thì lấy
 * mặc định; khối lạ bị bỏ, khối trùng bị gộp, khối còn thiếu được thêm vào
 * cuối theo thứ tự mặc định để không mất nội dung nào.
 */
export function parseBillTemplate(value: unknown): BillTemplate {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ...DEFAULT_BILL_TEMPLATE, sections: [...DEFAULT_SECTIONS], hidden: [] }
  }
  const raw = value as Record<string, unknown>
  const size: BillSize =
    typeof raw.size === 'string' && (BILL_SIZES as readonly string[]).includes(raw.size)
      ? (raw.size as BillSize)
      : DEFAULT_BILL_TEMPLATE.size

  const sections: BillSectionId[] = []
  if (Array.isArray(raw.sections)) {
    for (const item of raw.sections) {
      if (typeof item === 'string' && SECTION_IDS.has(item) && !sections.includes(item as BillSectionId)) {
        sections.push(item as BillSectionId)
      }
    }
  }
  for (const id of DEFAULT_SECTIONS) {
    if (!sections.includes(id)) sections.push(id)
  }

  const hidden: BillSectionId[] = []
  if (Array.isArray(raw.hidden)) {
    for (const item of raw.hidden) {
      if (typeof item === 'string' && SECTION_IDS.has(item) && !hidden.includes(item as BillSectionId)) {
        hidden.push(item as BillSectionId)
      }
    }
  }

  return {
    shopName: readString(raw.shopName, DEFAULT_BILL_TEMPLATE.shopName),
    shopAddress: readString(raw.shopAddress, DEFAULT_BILL_TEMPLATE.shopAddress),
    shopPhone: readString(raw.shopPhone, DEFAULT_BILL_TEMPLATE.shopPhone),
    footer: readString(raw.footer, DEFAULT_BILL_TEMPLATE.footer),
    size,
    sections,
    hidden,
  }
}

/** Bật/tắt hiển thị một khối trên hoá đơn; vị trí khối trong `sections` giữ nguyên. */
export function toggleSectionHidden(
  hidden: readonly BillSectionId[],
  id: BillSectionId,
): BillSectionId[] {
  return hidden.includes(id) ? hidden.filter((item) => item !== id) : [...hidden, id]
}

/** Đổi chỗ một khối lên (-1) hoặc xuống (+1); ra ngoài biên thì giữ nguyên. */
export function moveSection(
  sections: BillSectionId[],
  index: number,
  direction: -1 | 1,
): BillSectionId[] {
  const target = index + direction
  if (index < 0 || index >= sections.length || target < 0 || target >= sections.length) {
    return sections
  }
  const next = [...sections]
  const current = next[index]
  const other = next[target]
  if (current === undefined || other === undefined) return sections
  next[index] = other
  next[target] = current
  return next
}

/** Chỉ số mục gần con trỏ nhất theo chiều dọc (toạ độ lấy từ getBoundingClientRect). */
export function nearestIndexByY(
  rects: readonly { top: number; height: number }[],
  clientY: number,
): number {
  let target = 0
  let best = Number.POSITIVE_INFINITY
  rects.forEach((rect, index) => {
    const center = rect.top + rect.height / 2
    const distance = Math.abs(clientY - center)
    if (distance < best) {
      best = distance
      target = index
    }
  })
  return target
}

/** Kéo thả: chuyển khối ở vị trí `from` tới vị trí `to`, giữ nguyên nếu trùng hoặc ngoài biên. */
export function reorderSections(
  sections: BillSectionId[],
  from: number,
  to: number,
): BillSectionId[] {
  if (
    from === to ||
    from < 0 ||
    from >= sections.length ||
    to < 0 ||
    to >= sections.length
  ) {
    return sections
  }
  const next = [...sections]
  const [moved] = next.splice(from, 1)
  if (moved === undefined) return sections
  next.splice(to, 0, moved)
  return next
}

export function sectionLabel(id: BillSectionId): string {
  return BILL_SECTIONS.find((section) => section.id === id)?.label ?? id
}
