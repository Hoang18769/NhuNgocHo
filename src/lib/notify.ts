import { toast } from 'sonner'

/** Thông báo thành công (3 giây). */
export function notifySuccess(message: string): void {
  toast.success(message, { duration: 3000 })
}

/** Thông báo thông tin (3 giây). */
export function notifyInfo(message: string): void {
  toast.info(message, { duration: 3000 })
}

/** Cảnh báo (5 giây). */
export function notifyWarning(message: string): void {
  toast.warning(message, { duration: 5000 })
}

/** Lỗi (5 giây). */
export function notifyError(message: string): void {
  toast.error(message, { duration: 5000 })
}

/** Lưu đơn xong: toast kèm mã đơn + nút mở chi tiết đơn (A-03). */
export function notifyOrderSaved(message: string, onOpenOrder: () => void): void {
  toast.success(message, {
    duration: 6000,
    action: { label: 'Mở đơn', onClick: onOpenOrder },
  })
}