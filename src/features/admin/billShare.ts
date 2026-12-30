import { adminMarkOrderPrinted, type OrderDetail } from '@/data/orders'
import { fetchPrintMode } from '@/data/settings'
import {
  blobToBase64,
  getAdminNativeBridge,
  parseBridgeResult,
  saveBlob,
} from '@/lib/adminApp'
import type { BillTemplate } from '@/lib/billTemplate'
import {
  DEFAULT_PRINT_APP,
  DEFAULT_PRINT_MODE,
  getPrintApp,
  printAppLabel,
  type PrintAppKey,
  type PrintMode,
} from '@/lib/printSettings'
import { friendlyDataError } from '@/lib/errors'
import { notifyError, notifyInfo, notifySuccess } from '@/lib/notify'
import { billFileName, buildBill } from './bill'
import { canvasToPngFile, renderBillToCanvas } from './billCanvas'

/**
 * Chia sẻ ảnh hoá đơn PNG sang bảng chia sẻ của thiết bị (thủ công, mặc định)
 * hoặc mở thẳng app in đã chọn tới màn hình chỉnh sửa ảnh (tự động — D-68/D-73).
 * Có thể truyền môi trường giả trong test (không có navigator/DOM thật).
 */

export type ShareOutcome = 'shared' | 'native' | 'chooser' | 'downloaded' | 'cancelled'

export type NativePrintFn = (
  base64: string,
  fileName: string,
  mode?: PrintMode,
  app?: PrintAppKey,
) => string | boolean

export type BillShareEnvironment = {
  canShare?: (data: ShareData) => boolean
  share?: (data: ShareData) => Promise<void>
  download?: (file: File) => void
  nativePrint?: NativePrintFn
  toBase64?: (blob: Blob) => Promise<string>
  printSettings?: { mode: PrintMode; app: PrintAppKey }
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
  void saveBlob(file, file.name).catch(() => {})
}

/**
 * Trong app Android gửi thẳng PNG cho Aiyin qua cầu nối native; người dùng
 * huỷ/không có Aiyin thì native tự mở bảng chia sẻ, lỗi cầu nối thì rơi về
 * navigator.share rồi tải ảnh. Huỷ (AbortError) trả 'cancelled' và KHÔNG tải
 * ảnh thay thế.
 */
export async function shareBillImage(
  canvas: HTMLCanvasElement,
  fileName: string,
  env?: BillShareEnvironment,
): Promise<ShareOutcome> {
  const file = canvasToPngFile(canvas, fileName)
  const settings = env?.printSettings ?? { mode: DEFAULT_PRINT_MODE, app: getPrintApp() }
  const bridge = getAdminNativeBridge()
  let nativePrint: NativePrintFn | undefined = env?.nativePrint
  if (!nativePrint && bridge) {
    if (typeof bridge.printBillPngTo === 'function') {
      const printTo = bridge.printBillPngTo.bind(bridge)
      nativePrint = (base64, name, mode, app) =>
        printTo(base64, name, mode ?? settings.mode, app ?? settings.app)
    } else if (typeof bridge.printBillPng === 'function') {
      const legacyPrint = bridge.printBillPng.bind(bridge)
      nativePrint = (base64, name) => legacyPrint(base64, name)
    }
  }
  if (nativePrint) {
    try {
      const toBase64 = env?.toBase64 ?? blobToBase64
      const base64 = await toBase64(file)
      const result = parseBridgeResult(
        nativePrint(base64, fileName, settings.mode, settings.app),
      )
      if (result.ok) return result.target === 'chooser' ? 'chooser' : 'native'
    } catch {
      // Cầu nối lỗi → thử chia sẻ/tải ảnh như web thường (thủ công).
    }
  }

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
  /** Dùng trong test/truyền sẵn; mặc định đọc `print_mode` từ DB. */
  printMode?: PrintMode
  /** Dùng trong test/truyền sẵn; mặc định đọc app đã chọn trong localStorage. */
  printApp?: PrintAppKey
}

export type PrintBillResult = {
  outcome: ShareOutcome | 'error'
  /** Mốc in lần đầu do DB trả; null nếu huỷ hoặc đánh dấu lỗi. */
  printedAt: string | null
}

/**
 * Tạo ảnh hoá đơn, chia sẻ/tải ảnh rồi đánh dấu đơn đã in.
 * Hình thức in lấy từ DB (`print_mode`: manual mặc định / auto); app in tự động
 * lấy từ localStorage. Auto không mở được app thì native rơi về bảng chia sẻ.
 * Không đánh dấu khi người dùng huỷ bảng chia sẻ; lỗi đánh dấu chỉ báo nhẹ,
 * không chặn in lại.
 */
export async function printOrderBill(
  order: OrderDetail,
  template: BillTemplate,
  options: PrintBillOptions = {},
): Promise<PrintBillResult> {
  let outcome: ShareOutcome
  let printSettings = options.env?.printSettings
  try {
    const canvas = renderBillToCanvas(buildBill(order), template)
    if (!printSettings) {
      let mode: PrintMode = options.printMode ?? DEFAULT_PRINT_MODE
      if (options.printMode === undefined) {
        try {
          mode = await fetchPrintMode()
        } catch {
          // Lỗi đọc DB → fallback thủ công theo yêu cầu.
          mode = DEFAULT_PRINT_MODE
        }
      }
      const app = options.printApp ?? getPrintApp()
      printSettings = { mode, app }
    }
    outcome = await shareBillImage(canvas, billFileName(order.code), {
      ...options.env,
      printSettings,
    })
  } catch {
    notifyError('Không tạo được ảnh hoá đơn trên thiết bị này.')
    return { outcome: 'error', printedAt: null }
  }

  if (outcome === 'cancelled') return { outcome, printedAt: null }
  const activeSettings = printSettings ?? {
    mode: DEFAULT_PRINT_MODE,
    app: DEFAULT_PRINT_APP,
  }

  if (outcome === 'native') {
    const label =
      activeSettings.mode === 'auto' ? printAppLabel(activeSettings.app) : 'Aiyin'
    notifySuccess(`Đã mở hoá đơn #${order.code} trong ${label} để in.`)
  } else if (outcome === 'chooser') {
    notifySuccess(`Đã mở bảng chia sẻ hoá đơn #${order.code} — chọn ứng dụng in.`)
  } else if (outcome === 'shared') {
    notifySuccess(`Đã chia sẻ hoá đơn #${order.code} — chọn ứng dụng in để in.`)
  } else {
    notifyInfo(`Đã tải ảnh hoá đơn #${order.code}. Mở ảnh và chọn ứng dụng in.`)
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
