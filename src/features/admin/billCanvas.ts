import { formatVnd } from '@/lib/money'
import type { BillSectionId, BillSize, BillTemplate } from '@/lib/billTemplate'
import { formatSignedVnd, type BillDoc } from './bill'

/**
 * Vẽ hoá đơn thành ảnh PNG (FR-51, D-67).
 *
 * Bố cục dọc gọn: chiều rộng theo 3 mức kích thước, chiều cao theo nội dung;
 * các trường ngắn ghép chung đoạn/ngắt dòng, món chỉ chiếm thêm dòng khi tên
 * hoặc lựa chọn/ghi chú dài. Tách phần tính toán (layoutBill, test được bằng
 * thước đo giả) khỏi phần vẽ canvas thật.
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

function sectionHasContent(id: string, doc: BillDoc, template: BillTemplate): boolean {
  switch (id) {
    case 'header':
      return Boolean(
        template.shopName.trim() || template.shopAddress.trim() || template.shopPhone.trim(),
      )
    case 'order':
      return true
    case 'customer':
      return Boolean(
        doc.customerName ||
          doc.customerPhone ||
          doc.deliveryRecipient ||
          doc.deliveryAddress ||
          doc.locateNote,
      )
    case 'items':
      return doc.items.length > 0
    case 'totals':
      return true
    case 'payment':
      return Boolean(doc.payment.trim())
    case 'note':
      return Boolean(doc.note && doc.note.trim())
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

  const fTitle = billFont(700, m.title)
  const fBody = billFont(400, m.body)
  const fStrong = billFont(600, m.body)
  const fBodyBold = billFont(700, m.body)
  const fSmall = billFont(400, m.small)
  const fTotal = billFont(700, m.total)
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
    if (!sectionHasContent(rawId, doc, template)) continue
    addGap()
    drewAny = true
    const blockTop = y

    switch (rawId) {
      case 'header': {
        if (template.shopName.trim()) {
          paragraph(template.shopName.trim(), {
            font: fTitle,
            size: m.title,
            color: ink,
            align: 'center',
          })
        }
        if (template.shopAddress.trim()) {
          paragraph(template.shopAddress.trim(), {
            font: fSmall,
            size: m.small,
            color: muted,
            align: 'center',
          })
        }
        if (template.shopPhone.trim()) {
          paragraph(`ĐT: ${template.shopPhone.trim()}`, {
            font: fSmall,
            size: m.small,
            color: muted,
            align: 'center',
          })
        }
        y += 3
        rule(false)
        break
      }

      case 'order': {
        const meta = [
          `Đơn ${doc.code}`,
          doc.typeLabel,
          doc.timeLabel,
          `Đặt ${doc.createdAt}`,
        ].filter(Boolean)
        paragraph(meta.join(' · '), { font: fStrong, size: m.body, color: ink })
        break
      }

      case 'customer': {
        const who = [doc.customerName, doc.customerPhone].filter(Boolean).join(' · ')
        if (who) paragraph(`Khách: ${who}`, { font: fBody, size: m.body, color: ink })
        const contact = [doc.customerName, doc.customerPhone].filter(Boolean).join(' · ')
        if (doc.deliveryRecipient && doc.deliveryRecipient !== contact) {
          paragraph(`Giao cho: ${doc.deliveryRecipient}`, { font: fBody, size: m.body, color: ink })
        }
        if (doc.deliveryAddress || doc.locateNote) {
          const address = doc.deliveryAddress ? `Đ/c: ${doc.deliveryAddress}` : 'Đ/c: —'
          const locate = doc.locateNote ? ` (${doc.locateNote})` : ''
          paragraph(`${address}${locate}`, { font: fBody, size: m.body, color: ink })
        }
        break
      }

      case 'items': {
        const amountCol =
          Math.max(0, ...doc.items.map((item) => measure(formatVnd(item.amount), fBodyBold))) + 8
        const nameWidth = Math.max(40, contentWidth - amountCol)
        doc.items.forEach((item, index) => {
          const startY = y
          const nameLines = wrapText(`${item.qty} × ${item.name}`, fStrong, nameWidth, measure)
          const amountText = formatVnd(item.amount)
          ops.push({
            type: 'text',
            x: right,
            y: startY,
            text: amountText,
            font: fBodyBold,
            align: 'right',
            color: ink,
          })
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
            y += lineHeight(m.body)
          }
          if (item.detail) {
            paragraph(item.detail, { font: fSmall, size: m.small, color: muted })
          }
          if (index < doc.items.length - 1) y += 3
        })
        break
      }

      case 'totals': {
        const rows: { label: string; value: string; kind: 'normal' | 'total' }[] = [
          { label: 'Tạm tính', value: formatVnd(doc.subtotal), kind: 'normal' },
        ]
        if (doc.deliveryFee !== null) {
          rows.push({ label: 'Phí ship', value: formatVnd(doc.deliveryFee), kind: 'normal' })
        }
        for (const adjustment of doc.adjustments) {
          rows.push({
            label: adjustment.label,
            value: formatSignedVnd(adjustment.amount),
            kind: 'normal',
          })
        }
        rows.push({ label: 'Tổng', value: formatVnd(doc.total), kind: 'total' })

        for (const row of rows) {
          if (row.kind === 'total') {
            y += 3
            rule(false)
            y += 4
            const size = m.total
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
            const size = m.body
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
        paragraph(`Thanh toán: ${doc.payment}`, { font: fBody, size: m.body, color: ink })
        break
      }

      case 'note': {
        if (doc.note) {
          paragraph(`Ghi chú: ${doc.note}`, { font: fBody, size: m.body, color: ink })
        }
        break
      }

      case 'footer': {
        y += 2
        rule(true)
        y += 5
        paragraph(template.footer.trim(), {
          font: fSmall,
          size: m.small,
          color: muted,
          align: 'center',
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
