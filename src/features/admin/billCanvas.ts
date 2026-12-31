import { formatVnd } from '@/lib/money'
import {
  getBlockConfig,
  sectionDefFor,
  type BillBlockConfig,
  type BillSectionId,
  type BillSize,
  type BillTemplate,
} from '@/lib/billTemplate'
import { formatSignedVnd, type BillDoc } from './bill'

/**
 * Vẽ hoá đơn thành ảnh PNG (FR-51, D-67, D-76).
 *
 * Bố cục dọc gọn: chiều rộng theo 3 mức kích thước, chiều cao theo nội dung;
 * các trường ngắn ghép chung đoạn/ngắt dòng, món chỉ chiếm thêm dòng khi tên
 * hoặc lựa chọn/ghi chú dài. Tách phần tính toán (layoutBill, test được bằng
 * thước đo giả) khỏi phần vẽ canvas thật. Mỗi khối đọc tuỳ chỉnh sâu
 * (tiêu đề, nhãn, trường bật/tắt, căn lề, hệ số cỡ chữ) từ `template.blocks`.
 */

export type TextMeasurer = (text: string, font: string) => number

export type BillMetrics = {
  /** Chiều rộng CSS px (nhân scale khi xuất PNG). */
  width: number
  padding: number
  title: number
  body: number
  small: number
  total: number
  /** Hệ số nhân chiều cao dòng. */
  lineHeight: number
  /** Khoảng cách giữa các khối. */
  gap: number
  /** Hệ số phóng khi xuất ảnh PNG để in nét. */
  scale: number
}

/**
 * Ảnh cùng rộng 448px (~56mm ở 203dpi) và scale 1 để máy in co đúng 1:1, chữ
 * sắc nét; 3 mức Nhỏ/Vừa/Lớn khác nhau bằng cỡ chữ (không đổi chiều rộng, nếu
 * đổi chiều rộng thì máy in co ảnh về khổ giấy làm cỡ chữ bị ngược và lệch ít).
 */
export const BILL_METRICS: Record<BillSize, BillMetrics> = {
  small: { width: 448, padding: 18, title: 32, body: 24, small: 19, total: 28, lineHeight: 1.3, gap: 9, scale: 1 },
  medium: { width: 448, padding: 18, title: 40, body: 30, small: 24, total: 35, lineHeight: 1.32, gap: 10, scale: 1 },
  large: { width: 448, padding: 18, title: 50, body: 38, small: 30, total: 44, lineHeight: 1.34, gap: 12, scale: 1 },
}

const FONT_FAMILY = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif'

export function billFont(weight: number, size: number): string {
  return `${weight} ${size}px ${FONT_FAMILY}`
}

export type BillDrawOp =
  | {
      type: 'text'
      x: number
      y: number
      text: string
      font: string
      align: 'left' | 'right' | 'center'
      color: string
    }
  | { type: 'line'; x1: number; y: number; x2: number; color: string; dashed?: boolean }

export type BillBlockSpan = {
  id: BillSectionId
  /** Toạ độ dọc (CSS px) của khối trong ảnh hoá đơn. */
  top: number
  height: number
}

export type BillLayout = {
  width: number
  height: number
  scale: number
  ops: BillDrawOp[]
  /** Vị trí từng khối thực sự được vẽ (khối rỗng bị bỏ qua). */
  blocks: BillBlockSpan[]
}

/**
 * Ngắt đoạn theo chiều rộng: giữ nguyên từ, từ quá dài thì cắt theo ký tự.
 * Xuống dòng thủ công trong chuỗi (\n) được tôn trọng.
 */
export function wrapText(
  text: string,
  font: string,
  maxWidth: number,
  measure: TextMeasurer,
): string[] {
  const lines: string[] = []
  const breakLong = (word: string): string => {
    let chunk = ''
    for (const ch of Array.from(word)) {
      if (chunk && measure(chunk + ch, font) > maxWidth) {
        lines.push(chunk)
        chunk = ch
      } else {
        chunk += ch
      }
    }
    return chunk
  }

  for (const paragraph of text.split(/\r?\n/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean)
    if (words.length === 0) continue
    let current = ''
    for (const word of words) {
      if (!current) {
        if (measure(word, font) <= maxWidth) current = word
        else current = breakLong(word)
        continue
      }
      const candidate = `${current} ${word}`
      if (measure(candidate, font) <= maxWidth) {
        current = candidate
        continue
      }
      lines.push(current)
      if (measure(word, font) <= maxWidth) current = word
      else current = breakLong(word)
    }
    if (current) lines.push(current)
  }
  return lines
}

/** Trường con có đang bật không (thiếu thì coi như bật, khớp mặc định). */
function fieldEnabled(block: BillBlockConfig, key: string): boolean {
  return block.fields[key] !== false
}

/** Nhãn tuỳ chỉnh; thiếu thì dùng nhãn mặc định (rỗng = cố ý bỏ chữ trước). */
function labelText(block: BillBlockConfig, key: string, fallback: string): string {
  const value = block.labels[key]
  return typeof value === 'string' ? value.trim() : fallback
}

function sectionHasContent(
  id: BillSectionId,
  doc: BillDoc,
  template: BillTemplate,
  block: BillBlockConfig,
): boolean {
  const def = sectionDefFor(id)
  const hasTitle = def.supportsTitle && block.title.trim().length > 0
  const on = (key: string) => fieldEnabled(block, key)

  switch (id) {
    case 'header':
      return Boolean(
        (on('shopName') && template.shopName.trim()) ||
          (on('shopAddress') && template.shopAddress.trim()) ||
          (on('shopPhone') && template.shopPhone.trim()),
      )
    case 'order':
      return hasTitle || on('code') || on('type') || on('time') || on('created')
    case 'customer':
      return Boolean(
        hasTitle ||
          (on('name') && doc.customerName) ||
          (on('phone') && doc.customerPhone) ||
          (on('recipient') && doc.deliveryRecipient) ||
          (on('address') && doc.deliveryAddress) ||
          (on('locateNote') && doc.locateNote),
      )
    case 'items':
      return doc.items.length > 0
    case 'totals':
      return true
    case 'payment':
      return Boolean(doc.payment.trim() || hasTitle)
    case 'note':
      return Boolean((doc.note && doc.note.trim()) || hasTitle)
    case 'footer':
      return Boolean(template.footer.trim())
    default:
      return false
  }
}

/**
 * Tính toàn bộ vị trí chữ/đường kẻ và chiều cao ảnh theo nội dung.
 * `measure` được truyền vào để test không cần DOM canvas.
 */
export function layoutBill(
  doc: BillDoc,
  template: BillTemplate,
  measure: TextMeasurer,
): BillLayout {
  const m = BILL_METRICS[template.size] ?? BILL_METRICS.medium
  const width = m.width
  const left = m.padding
  const right = width - m.padding
  const contentWidth = right - left
  const ink = '#000000'
  const muted = '#333333'

  const ops: BillDrawOp[] = []
  const blocks: BillBlockSpan[] = []
  const hidden = new Set<string>(template.hidden ?? [])
  let y = m.padding
  let drewAny = false

  const lineHeight = (size: number) => size * m.lineHeight

  function paragraph(
    text: string,
    options: {
      font: string
      size: number
      color: string
      align?: 'left' | 'center' | 'right'
      x?: number
      maxWidth?: number
    },
  ): number {
    const x = options.x ?? left
    const maxWidth = options.maxWidth ?? contentWidth
    const align = options.align ?? 'left'
    const lines = wrapText(text, options.font, maxWidth, measure)
    const step = lineHeight(options.size)
    for (const line of lines) {
      const tx = align === 'center' ? x + maxWidth / 2 : align === 'right' ? x + maxWidth : x
      ops.push({ type: 'text', x: tx, y, text: line, font: options.font, align, color: options.color })
      y += step
    }
    return lines.length * step
  }

  function rule(dashed = false): void {
    ops.push({ type: 'line', x1: left, y, x2: right, color: muted, dashed })
    y += 1
  }

  function addGap(): void {
    if (drewAny) y += m.gap
  }

  for (const rawId of template.sections) {
    if (hidden.has(rawId)) continue
    const def = sectionDefFor(rawId)
    const block = getBlockConfig(template, rawId)
    if (!sectionHasContent(rawId, doc, template, block)) continue
    addGap()
    drewAny = true
    const blockTop = y

    const scale = block.fontScale
    const titleSize = m.title * scale
    const bodySize = m.body * scale
    const smallSize = m.small * scale
    const totalSize = m.total * scale
    const fTitle = billFont(700, titleSize)
    const fBody = billFont(400, bodySize)
    const fStrong = billFont(600, bodySize)
    const fBodyBold = billFont(700, bodySize)
    const fSmall = billFont(400, smallSize)
    const fTotal = billFont(700, totalSize)
    const align = def.supportsAlign ? block.align : 'left'

    const title = def.supportsTitle ? block.title.trim() : ''
    if (title) {
      paragraph(title, { font: fStrong, size: bodySize, color: ink, align })
    }

    switch (rawId) {
      case 'header': {
        if (fieldEnabled(block, 'shopName') && template.shopName.trim()) {
          paragraph(template.shopName.trim(), {
            font: fTitle,
            size: titleSize,
            color: ink,
            align,
          })
        }
        if (fieldEnabled(block, 'shopAddress') && template.shopAddress.trim()) {
          paragraph(template.shopAddress.trim(), {
            font: fSmall,
            size: smallSize,
            color: muted,
            align,
          })
        }
        if (fieldEnabled(block, 'shopPhone') && template.shopPhone.trim()) {
          const prefix = labelText(block, 'phonePrefix', 'ĐT')
          const phone = template.shopPhone.trim()
          paragraph(prefix ? `${prefix}: ${phone}` : phone, {
            font: fSmall,
            size: smallSize,
            color: muted,
            align,
          })
        }
        y += 3
        rule(false)
        break
      }

      case 'order': {
        const meta: string[] = []
        if (fieldEnabled(block, 'code')) {
          const prefix = labelText(block, 'codePrefix', 'Đơn')
          meta.push(prefix ? `${prefix} ${doc.code}` : doc.code)
        }
        if (fieldEnabled(block, 'type') && doc.typeLabel) meta.push(doc.typeLabel)
        if (fieldEnabled(block, 'time') && doc.timeLabel) meta.push(doc.timeLabel)
        if (fieldEnabled(block, 'created')) {
          const prefix = labelText(block, 'createdPrefix', 'Đặt')
          meta.push(prefix ? `${prefix} ${doc.createdAt}` : doc.createdAt)
        }
        if (meta.length > 0) {
          paragraph(meta.join(' · '), { font: fStrong, size: bodySize, color: ink, align })
        }
        break
      }

      case 'customer': {
        const whoParts: string[] = []
        if (fieldEnabled(block, 'name') && doc.customerName) whoParts.push(doc.customerName)
        if (fieldEnabled(block, 'phone') && doc.customerPhone) whoParts.push(doc.customerPhone)
        const who = whoParts.join(' · ')
        if (who) {
          const prefix = labelText(block, 'customerPrefix', 'Khách')
          paragraph(prefix ? `${prefix}: ${who}` : who, {
            font: fBody,
            size: bodySize,
            color: ink,
            align,
          })
        }
        const contact = [doc.customerName, doc.customerPhone].filter(Boolean).join(' · ')
        if (
          fieldEnabled(block, 'recipient') &&
          doc.deliveryRecipient &&
          doc.deliveryRecipient !== contact
        ) {
          const prefix = labelText(block, 'recipientPrefix', 'Giao cho')
          paragraph(prefix ? `${prefix}: ${doc.deliveryRecipient}` : doc.deliveryRecipient, {
            font: fBody,
            size: bodySize,
            color: ink,
            align,
          })
        }
        const addrOn = fieldEnabled(block, 'address')
        const locateOn = fieldEnabled(block, 'locateNote')
        const hasAddressLine = (addrOn && Boolean(doc.deliveryAddress)) || (locateOn && Boolean(doc.locateNote))
        if (hasAddressLine) {
          if (addrOn) {
            const prefix = labelText(block, 'addressPrefix', 'Đ/c')
            const address = doc.deliveryAddress
              ? prefix
                ? `${prefix}: ${doc.deliveryAddress}`
                : doc.deliveryAddress
              : prefix
                ? `${prefix}: —`
                : '—'
            const locate = locateOn && doc.locateNote ? ` (${doc.locateNote})` : ''
            paragraph(`${address}${locate}`, {
              font: fBody,
              size: bodySize,
              color: ink,
              align,
            })
          } else if (doc.locateNote) {
            const prefix = labelText(block, 'locatePrefix', 'Ghi chú tìm nhà')
            paragraph(prefix ? `${prefix}: ${doc.locateNote}` : doc.locateNote, {
              font: fBody,
              size: bodySize,
              color: ink,
              align,
            })
          }
        }
        break
      }

      case 'items': {
        const showAmount = fieldEnabled(block, 'amount')
        const showDetail = fieldEnabled(block, 'detail')
        const amountCol = showAmount
          ? Math.max(0, ...doc.items.map((item) => measure(formatVnd(item.amount), fBodyBold))) + 8
          : 0
        const nameWidth = Math.max(40, contentWidth - amountCol)
        doc.items.forEach((item, index) => {
          const startY = y
          const nameLines = wrapText(`${item.qty} × ${item.name}`, fStrong, nameWidth, measure)
          if (showAmount) {
            ops.push({
              type: 'text',
              x: right,
              y: startY,
              text: formatVnd(item.amount),
              font: fBodyBold,
              align: 'right',
              color: ink,
            })
          }
          for (const line of nameLines) {
            ops.push({
              type: 'text',
              x: left,
              y,
              text: line,
              font: fStrong,
              align: 'left',
              color: ink,
            })
            y += lineHeight(bodySize)
          }
          if (showDetail && item.detail) {
            paragraph(item.detail, { font: fSmall, size: smallSize, color: muted })
          }
          if (index < doc.items.length - 1) y += 3
        })
        break
      }

      case 'totals': {
        const rows: { label: string; value: string; kind: 'normal' | 'total' }[] = []
        if (fieldEnabled(block, 'subtotal')) {
          rows.push({
            label: labelText(block, 'subtotal', 'Tạm tính'),
            value: formatVnd(doc.subtotal),
            kind: 'normal',
          })
        }
        if (fieldEnabled(block, 'deliveryFee') && doc.deliveryFee !== null) {
          rows.push({
            label: labelText(block, 'deliveryFee', 'Phí ship'),
            value: formatVnd(doc.deliveryFee),
            kind: 'normal',
          })
        }
        if (fieldEnabled(block, 'adjustments')) {
          for (const adjustment of doc.adjustments) {
            rows.push({
              label: adjustment.label,
              value: formatSignedVnd(adjustment.amount),
              kind: 'normal',
            })
          }
        }
        rows.push({
          label: labelText(block, 'total', 'Tổng'),
          value: formatVnd(doc.total),
          kind: 'total',
        })

        for (const row of rows) {
          if (row.kind === 'total') {
            y += 3
            rule(false)
            y += 4
            const size = totalSize
            const font = fTotal
            const valueWidth = measure(row.value, font)
            const labelWidth = Math.max(40, contentWidth - valueWidth - 8)
            const startY = y
            const lines = wrapText(row.label, font, labelWidth, measure)
            ops.push({ type: 'text', x: right, y: startY, text: row.value, font, align: 'right', color: ink })
            for (const line of lines) {
              ops.push({ type: 'text', x: left, y, text: line, font, align: 'left', color: ink })
              y += lineHeight(size)
            }
          } else {
            const size = bodySize
            const font = fBody
            const valueWidth = measure(row.value, font)
            const labelWidth = Math.max(40, contentWidth - valueWidth - 8)
            const startY = y
            const lines = wrapText(row.label, font, labelWidth, measure)
            ops.push({ type: 'text', x: right, y: startY, text: row.value, font, align: 'right', color: ink })
            for (const line of lines) {
              ops.push({ type: 'text', x: left, y, text: line, font, align: 'left', color: ink })
              y += lineHeight(size)
            }
            y += 1
          }
        }
        break
      }

      case 'payment': {
        const label = labelText(block, 'prefix', 'Thanh toán')
        paragraph(label ? `${label}: ${doc.payment}` : doc.payment, {
          font: fBody,
          size: bodySize,
          color: ink,
          align,
        })
        break
      }

      case 'note': {
        if (doc.note) {
          const label = labelText(block, 'prefix', 'Ghi chú')
          paragraph(label ? `${label}: ${doc.note}` : doc.note, {
            font: fBody,
            size: bodySize,
            color: ink,
            align,
          })
        }
        break
      }

      case 'footer': {
        y += 2
        rule(true)
        y += 5
        paragraph(template.footer.trim(), {
          font: fSmall,
          size: smallSize,
          color: muted,
          align,
        })
        break
      }
    }

    blocks.push({ id: rawId, top: blockTop, height: Math.max(1, y - blockTop) })
  }

  const height = Math.ceil(y + m.padding)
  return { width, height, scale: m.scale, ops, blocks }
}

export const MAX_CANVAS_PX = 16000

/** Vẽ layout lên context 2D (nền trắng, chữ đen, nét liền/đứt). */
export function drawBillLayout(ctx: CanvasRenderingContext2D, layout: BillLayout): void {
  ctx.save()
  ctx.scale(layout.scale, layout.scale)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, layout.width, layout.height)
  ctx.textBaseline = 'top'
  for (const op of layout.ops) {
    if (op.type === 'text') {
      ctx.font = op.font
      ctx.fillStyle = op.color
      ctx.textAlign = op.align
      ctx.fillText(op.text, op.x, op.y)
    } else {
      ctx.strokeStyle = op.color
      ctx.lineWidth = 1
      ctx.setLineDash(op.dashed ? [3, 3] : [])
      ctx.beginPath()
      ctx.moveTo(op.x1, op.y + 0.5)
      ctx.lineTo(op.x2, op.y + 0.5)
      ctx.stroke()
    }
  }
  ctx.setLineDash([])
  ctx.restore()
}

export type BillRender = {
  canvas: HTMLCanvasElement
  layout: BillLayout
}

/** Vẽ hoá đơn ra canvas và trả kèm layout (dùng cho xem trước ở A-08). */
export function renderBillPreview(doc: BillDoc, template: BillTemplate): BillRender {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ vẽ ảnh hoá đơn.')
  const measure: TextMeasurer = (text, font) => {
    ctx.font = font
    return ctx.measureText(text).width
  }
  const layout = layoutBill(doc, template, measure)
  let scale = layout.scale
  let pixelHeight = Math.ceil(layout.height * scale)
  if (pixelHeight > MAX_CANVAS_PX) {
    scale = scale * (MAX_CANVAS_PX / pixelHeight)
    pixelHeight = MAX_CANVAS_PX
  }
  const pixelWidth = Math.ceil(layout.width * scale)
  canvas.width = pixelWidth
  canvas.height = pixelHeight
  const drawCtx = canvas.getContext('2d')
  if (!drawCtx) throw new Error('Trình duyệt không hỗ trợ vẽ ảnh hoá đơn.')
  drawBillLayout(drawCtx, { ...layout, scale })
  return { canvas, layout }
}

/** Tạo canvas PNG thật từ dữ liệu hoá đơn (đồng bộ, dùng được ngay trong cơn bấm). */
export function renderBillToCanvas(doc: BillDoc, template: BillTemplate): HTMLCanvasElement {
  return renderBillPreview(doc, template).canvas
}

/** Chuyển canvas sang File PNG đồng bộ (giữ user gesture để gọi navigator.share). */
export function canvasToPngFile(canvas: HTMLCanvasElement, fileName: string): File {
  const dataUrl = canvas.toDataURL('image/png')
  const comma = dataUrl.indexOf(',')
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : ''
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return new File([bytes], fileName, { type: 'image/png' })
}
