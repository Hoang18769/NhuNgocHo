import { useEffect, useRef } from 'react'
import { Check, ShoppingBag } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function CartAddConfirmation({
  open,
  productName,
  onClose,
  onViewCart,
}: {
  open: boolean
  productName: string
  onClose: () => void
  onViewCart: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      className="cart-add-dialog"
      aria-labelledby="cart-add-title"
      aria-describedby="cart-add-description"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialogRef.current?.close()
      }}
    >
      <div className="cart-add-dialog__content">
        <div className="cart-add-dialog__icon" aria-hidden="true">
          <Check />
        </div>
        <h2 id="cart-add-title">Đã thêm vào giỏ hàng</h2>
        <p id="cart-add-description">
          <strong>{productName}</strong> đã được thêm. Các tuỳ chọn trên trang món đã được đặt lại.
        </p>
        <div className="cart-add-dialog__actions">
          <Button type="button" variant="outline" onClick={onClose}>
            Tiếp tục chọn món
          </Button>
          <Button type="button" onClick={onViewCart}>
            <ShoppingBag aria-hidden="true" />
            Xem giỏ hàng
          </Button>
        </div>
      </div>
    </dialog>
  )
}
