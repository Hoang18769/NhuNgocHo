/**
 * Mẫu hoá đơn in (FR-51, D-67, D-76): thông tin quán, thứ tự khối, kích thước
 * và tuỳ chỉnh sâu bên trong từng khối (tiêu đề, nhãn, trường hiển thị, căn lề,
 * hệ số cỡ chữ). Lưu ở `shop_settings` khoá `bill_template` (jsonb); đọc/sửa ở A-08.
 */

export type BillSize = 'small' | 'medium' | 'large'

export const BILL_SIZES: readonly BillSize[] = ['small', 'medium', 'large']

export const BILL_SIZE_LABELS: Record<BillSize, string> = {
  small: 'Nhỏ',
  medium: 'Vừa',
  large: 'Lớn',
}

export type BillAlign = 'left' | 'center' | 'right'

export const BILL_ALIGNS: readonly { value: BillAlign; label: string }[] = [
  { value: 'left', label: 'Trái' },
  { value: 'center', label: 'Giữa' },
  { value: 'right', label: 'Phải' },
]

export const BILL_FONT_SCALE_MIN = 0.75
export const BILL_FONT_SCALE_MAX = 1.5

export type BillSectionId =
  | 'header'
  | 'order'
  | 'customer'
  | 'items'
  | 'totals'
  | 'payment'
  | 'note'
  | 'footer'

/** Một ô con bật/tắt được bên trong khối. */
export type BillFieldDef = {
  key: string
  label: string
}

/** Một nhãn/chữ cố định có thể sửa được trong khối. */
export type BillLabelDef = {
  key: string
  label: string
  fallback: string
}

export type BillSectionDef = {
  id: BillSectionId
  label: string
  supportsTitle: boolean
  supportsAlign: boolean
  defaultAlign: BillAlign
  fields: readonly BillFieldDef[]
  labels: readonly BillLabelDef[]
}

export const BILL_SECTIONS: readonly BillSectionDef[] = [
  {
    id: 'header',
    label: 'Thông tin quán',
    supportsTitle: false,
    supportsAlign: true,
    defaultAlign: 'center',
    fields: [
      { key: 'shopName', label: 'Tên quán' },
      { key: 'shopAddress', label: 'Địa chỉ quán' },
      { key: 'shopPhone', label: 'SĐT quán' },
    ],
    labels: [{ key: 'phonePrefix', label: 'Chữ trước SĐT', fallback: 'ĐT' }],
  },
  {
    id: 'order',
    label: 'Mã đơn, giờ đặt, loại đơn',
    supportsTitle: true,
    supportsAlign: true,
    defaultAlign: 'left',
    fields: [
      { key: 'code', label: 'Mã đơn' },
      { key: 'type', label: 'Loại đơn' },
      { key: 'time', label: 'Giờ hẹn/giờ nhận' },
      { key: 'created', label: 'Giờ đặt' },
    ],
    labels: [
      { key: 'codePrefix', label: 'Chữ trước mã đơn', fallback: 'Đơn' },
      { key: 'createdPrefix', label: 'Chữ trước giờ đặt', fallback: 'Đặt' },
    ],
  },
  {
    id: 'customer',
    label: 'Khách hàng và giao hàng',
    supportsTitle: true,
    supportsAlign: true,
    defaultAlign: 'left',
    fields: [
      { key: 'name', label: 'Tên khách' },
      { key: 'phone', label: 'SĐT khách' },
      { key: 'recipient', label: 'Người nhận' },
      { key: 'address', label: 'Địa chỉ giao' },
      { key: 'locateNote', label: 'Ghi chú tìm nhà' },
    ],
    labels: [
      { key: 'customerPrefix', label: 'Chữ trước khách', fallback: 'Khách' },
      { key: 'recipientPrefix', label: 'Chữ trước người nhận', fallback: 'Giao cho' },
      { key: 'addressPrefix', label: 'Chữ trước địa chỉ', fallback: 'Đ/c' },
      { key: 'locatePrefix', label: 'Chữ trước ghi chú tìm nhà', fallback: 'Ghi chú tìm nhà' },
    ],
  },
  {
    id: 'items',
    label: 'Danh sách món',
    supportsTitle: true,
    supportsAlign: false,
    defaultAlign: 'left',
    fields: [
      { key: 'detail', label: 'Lựa chọn, topping, ghi chú món' },
      { key: 'amount', label: 'Thành tiền món' },
    ],
    labels: [],
  },
  {
    id: 'totals',
    label: 'Tạm tính, phí ship, tổng',
    supportsTitle: true,
    supportsAlign: false,
    defaultAlign: 'left',
    fields: [
      { key: 'subtotal', label: 'Tạm tính' },
      { key: 'deliveryFee', label: 'Phí ship' },
      { key: 'adjustments', label: 'Phụ thu/giảm giá' },
    ],
    labels: [
      { key: 'subtotal', label: 'Nhãn tạm tính', fallback: 'Tạm tính' },
      { key: 'deliveryFee', label: 'Nhãn phí ship', fallback: 'Phí ship' },
      { key: 'total', label: 'Nhãn tổng', fallback: 'Tổng' },
    ],
  },
  {
    id: 'payment',
    label: 'Hình thức thanh toán',
    supportsTitle: true,
    supportsAlign: true,
    defaultAlign: 'left',
    fields: [],
    labels: [{ key: 'prefix', label: 'Chữ trước hình thức', fallback: 'Thanh toán' }],
  },
  {
    id: 'note',
    label: 'Ghi chú khách',
    supportsTitle: true,
    supportsAlign: true,
    defaultAlign: 'left',
    fields: [],
    labels: [{ key: 'prefix', label: 'Chữ trước ghi chú', fallback: 'Ghi chú' }],
  },
  {
    id: 'footer',
    label: 'Lời cảm ơn cuối bill',
    supportsTitle: false,
    supportsAlign: true,
    defaultAlign: 'center',
    fields: [],
    labels: [],
  },
]

const DEFAULT_SECTIONS: BillSectionId[] = BILL_SECTIONS.map((section) => section.id)

export type BillBlockConfig = {
  /** Tiêu đề tuỳ chọn đặt đầu khối (rỗng = không hiện). */
  title: string
  align: BillAlign
  /** Hệ số nhân cỡ chữ của khối, kẹp trong [0.75, 1.5]. */
  fontScale: number
  /** Bật/tắt từng trường con; thiếu thì mặc định hiện. */
  fields: Record<string, boolean>
  /** Nhãn/chữ cố định; thiếu thì dùng mặc định. */
  labels: Record<string, string>
}

export type BillTemplate = {
  shopName: string
  shopAddress: string
  shopPhone: string
  footer: string
  size: BillSize
  sections: BillSectionId[]
  /** Các khối đang ẩn (vẫn giữ vị trí trong `sections` để bật lại đúng chỗ). */
  hidden: BillSectionId[]
  /** Tuỳ chỉnh bên trong từng khối (D-76); dữ liệu cũ thiếu thì dùng mặc định. */
  blocks: Record<BillSectionId, BillBlockConfig>
}

function sectionDef(id: BillSectionId): BillSectionDef {
  return BILL_SECTIONS.find((section) => section.id === id) ?? BILL_SECTIONS[0]!
}

export function clampFontScale(value: number): number {
  if (!Number.isFinite(value)) return 1
  const clamped = Math.min(BILL_FONT_SCALE_MAX, Math.max(BILL_FONT_SCALE_MIN, value))
  return Math.round(clamped * 100) / 100
}

export function defaultBlockConfig(id: BillSectionId): BillBlockConfig {
  const section = sectionDef(id)
  const fields: Record<string, boolean> = {}
  for (const field of section.fields) fields[field.key] = true
  const labels: Record<string, string> = {}
  for (const label of section.labels) labels[label.key] = label.fallback
  return {
    title: '',
    align: section.defaultAlign,
    fontScale: 1,
    fields,
    labels,
  }
}

export function defaultBlocks(): Record<BillSectionId, BillBlockConfig> {
  const blocks = {} as Record<BillSectionId, BillBlockConfig>
  for (const section of BILL_SECTIONS) blocks[section.id] = defaultBlockConfig(section.id)
  return blocks
}

export const DEFAULT_BILL_TEMPLATE: BillTemplate = {
  shopName: 'Như Ngọc Hồ',
  shopAddress: '',
  shopPhone: '',
  footer: 'Cảm ơn quý khách!',
  size: 'medium',
  sections: [...DEFAULT_SECTIONS],
  hidden: [],
  blocks: defaultBlocks(),
}

/** Lấy cấu hình khối đã gộp mặc định (an toàn với dữ liệu cũ thiếu trường). */
export function getBlockConfig(template: BillTemplate, id: BillSectionId): BillBlockConfig {
  const base = defaultBlockConfig(id)
  const custom = template.blocks?.[id]
  if (!custom) return base
  const supportsTitle = sectionDef(id).supportsTitle
  return {
    title: supportsTitle && typeof custom.title === 'string' ? custom.title : base.title,
    align: custom.align ?? base.align,
    fontScale: clampFontScale(custom.fontScale ?? base.fontScale),
    fields: { ...base.fields, ...(custom.fields ?? {}) },
    labels: { ...base.labels, ...(custom.labels ?? {}) },
  }
}

/** Cập nhật một khối (dùng trong BillTemplateEditor). */
export function updateBlockConfig(
  template: BillTemplate,
  id: BillSectionId,
  updater: (block: BillBlockConfig) => BillBlockConfig,
): BillTemplate {
  const current = getBlockConfig(template, id)
  const next = updater(current)
  return {
    ...template,
    blocks: {
      ...template.blocks,
      [id]: {
        ...next,
        align: sectionDef(id).supportsAlign ? next.align : sectionDef(id).defaultAlign,
        fontScale: clampFontScale(next.fontScale),
      },
    },
  }
}

export function resetBlockConfig(template: BillTemplate, id: BillSectionId): BillTemplate {
  return {
    ...template,
    blocks: { ...template.blocks, [id]: defaultBlockConfig(id) },
  }
}

const SECTION_IDS = new Set<string>(DEFAULT_SECTIONS)

function readString(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback
}

function parseBlockConfig(section: BillSectionDef, value: unknown): BillBlockConfig {
  const base = defaultBlockConfig(section.id)
  if (!value || typeof value !== 'object' || Array.isArray(value)) return base
  const raw = value as Record<string, unknown>

  const align =
    section.supportsAlign &&
    typeof raw.align === 'string' &&
    BILL_ALIGNS.some((item) => item.value === raw.align)
      ? (raw.align as BillAlign)
      : base.align

  const fontScale =
    typeof raw.fontScale === 'number' && Number.isFinite(raw.fontScale)
      ? clampFontScale(raw.fontScale)
      : base.fontScale

  const fields = { ...base.fields }
  if (raw.fields && typeof raw.fields === 'object' && !Array.isArray(raw.fields)) {
    for (const field of section.fields) {
      const current = (raw.fields as Record<string, unknown>)[field.key]
      if (typeof current === 'boolean') fields[field.key] = current
    }
  }

  const labels = { ...base.labels }
  if (raw.labels && typeof raw.labels === 'object' && !Array.isArray(raw.labels)) {
    for (const label of section.labels) {
      const current = (raw.labels as Record<string, unknown>)[label.key]
      if (typeof current === 'string') labels[label.key] = current
    }
  }

  return {
    title: section.supportsTitle && typeof raw.title === 'string' ? raw.title : base.title,
    align,
    fontScale,
    fields,
    labels,
  }
}

function parseBlocks(value: unknown): Record<BillSectionId, BillBlockConfig> {
  const rawBlocks =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {}
  const blocks = {} as Record<BillSectionId, BillBlockConfig>
  for (const section of BILL_SECTIONS) {
    blocks[section.id] = parseBlockConfig(section, rawBlocks[section.id])
  }
  return blocks
}

/**
 * Đọc giá trị jsonb bất kỳ thành mẫu hoá đơn hợp lệ: thiếu/sai kiểu thì lấy
 * mặc định; khối lạ bị bỏ, khối trùng bị gộp, khối còn thiếu được thêm vào
 * cuối theo thứ tự mặc định để không mất nội dung nào. Dữ liệu cũ chưa có
 * `blocks` vẫn đọc được với mặc định từng khối.
 */
export function parseBillTemplate(value: unknown): BillTemplate {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {
      ...DEFAULT_BILL_TEMPLATE,
      sections: [...DEFAULT_SECTIONS],
      hidden: [],
      blocks: defaultBlocks(),
    }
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
    blocks: parseBlocks(raw.blocks),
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

export function sectionDefFor(id: BillSectionId): BillSectionDef {
  return sectionDef(id)
}
