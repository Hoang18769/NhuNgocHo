import { useRef } from 'react'
import { X } from 'lucide-react'
import { useDialogKeyboard } from '@/features/admin/useDialogKeyboard'

type ModalProps = {
  open: boolean
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
  children?: React.ReactNode
}

export function Modal({
  open,
  title,
  description,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Huỷ',
  danger = false,
  onConfirm,
  onCancel,
  children,
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  useDialogKeyboard({
    open,
    onClose: onCancel,
    containerRef: dialogRef,
    initialFocusRef: cancelRef,
  })

  if (!open) return null

  return (
    <div className="admin-dialog-overlay" role="presentation" onClick={onCancel}>
      <div
        ref={dialogRef}
        className="admin-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="admin-dialog__head">
          <h2 id="modal-title" className="admin-dialog__title">{title}</h2>
          <button type="button" className="icon-button" aria-label="Đóng" onClick={onCancel}>
            <X />
          </button>
        </div>
        {description ? <p className="admin-dialog__desc">{description}</p> : null}
        {children}
        <div className="admin-dialog__actions">
          <button ref={cancelRef} type="button" className="button button--ghost" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={danger ? 'button button--danger' : 'button button--primary'}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}