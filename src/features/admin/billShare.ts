import { adminMarkOrderPrinted, type OrderDetail } from '@/data/orders'
import type { BillTemplate } from '@/lib/billTemplate'
import { friendlyDataError } from '@/lib/errors'
import { notifyError, notifyInfo, notifySuccess } from '@/lib/notify'
import { billFileName, buildBill } from './bill'
import { canvasToPngFile, renderBillToCanvas } from './billCanvas'

/**
 * Chia sẻ ảnh hoá đơn PNG sang bảng chia sẻ của thiết bị (Aiyin) — FR-51, D-67.
 * Có thể truyền môi trường giả trong test (không có navigator/DOM thật).
 */

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled'

export type BillShareEnvironment = {
  canShare?: (data: ShareData) => boolean
  share?: (data: ShareData) => Promise<void>
  download?: (file: File) => void
}

export function isAbortError(err: unknown): boolean {
  return Boolean(
    err &&
      typeof err === 'object' &&
      'name' in err &&
      (err as { name?: unknown }).name === 'AbortError',
  )
}

/** Tải ảnh về máy (fallback khi thiết bị không chia sẻ tệp được). */
export function downloadBillFile(file: File): void {
  const url = URL.createObjectURL(file)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = file.name
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Gọi navigator.share với tệp PNG ngay trong cơn bấm (vì Web Share cần user
 * gesture). Huỷ (AbortError) thì trả 'cancelled' và KHÔNG tải ảnh thay thế.
 */
export async function shareBillImage(
  canvas: HTMLCanvasElement,
  fileName: string,
  env?: BillShareEnvironment,
): Promise<ShareOutcome> {
  const file = canvasToPngFile(canvas, fileName)
  const nav = typeof navigator !== 'undefined' ? navigator : undefined
  const share =
    env?.share ??
    (nav && typeof nav.share === 'function' ? nav.share.bind(nav) : undefined)
  const canShare =
    env?.canShare ??
    (nav && typeof nav.canShare === 'function' ? nav.canShare.bind(nav) : undefined)
  const download = env?.download ?? downloadBillFile

  const payload: ShareData = { files: [file], title: 'Hoá đơn' }
  const allowed = Boolean(share) && (canShare ? canShare(payload) : true)
  if (allowed && share) {
    try {
      await share(payload)
      return 'shared'
    } catch (err) {
      if (isAbortError(err)) return 'cancelled'
      // Không chia sẻ được (trình duyệt cũ / bị chặn) → tải ảnh thay thế.
    }
  }
  download(file)
  return 'downloaded'
}

export type PrintBillOptions = {
  env?: BillShareEnvironment
  markPrinted?: (orderId: number) => Promise<string>
}

export type PrintBillResult = {
  outcome: ShareOutcome | 'error'
  /** Mốc in lần đầu do DB trả; null nếu huỷ hoặc đánh dấu lỗi. */
  printedAt: string | null
}

/**
 * Tạo ảnh hoá đơn, chia sẻ/tải ảnh rồi đánh dấu đơn đã in.
 * Không đánh dấu khi người dùng huỷ bảng chia sẻ; lỗi đánh dấu chỉ báo nhẹ,
 * không chặn in lại.
 */
export async function printOrderBill(
  order: OrderDetail,
  template: BillTemplate,
  options: PrintBillOptions = {},
): Promise<PrintBillResult> {
  let outcome: ShareOutcome
  try {
    const canvas = renderBillToCanvas(buildBill(order), template)
    outcome = await shareBillImage(canvas, billFileName(order.code), options.env)
  } catch {
    notifyError('Không tạo được ảnh hoá đơn trên thiết bị này.')
    return { outcome: 'error', printedAt: null }
  }

  if (outcome === 'cancelled') return { outcome, printedAt: null }

  if (outcome === 'shared') {
    notifySuccess(`Đã chia sẻ hoá đơn #${order.code} — chọn Aiyin để in.`)
  } else {
    notifyInfo(`Đã tải ảnh hoá đơn #${order.code}. Mở ảnh và chọn Aiyin để in.`)
  }

  let printedAt: string | null = null
  try {
    const mark = options.markPrinted ?? adminMarkOrderPrinted
    printedAt = await mark(order.id)
  } catch (err) {
    notifyError(`Đã tạo ảnh in nhưng chưa đánh dấu được đơn đã in: ${friendlyDataError(err)}`)
  }
  return { outcome, printedAt }
}
