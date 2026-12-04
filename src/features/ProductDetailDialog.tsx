import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatVnd } from '@/lib/money'
import type { Product } from '@/data/menu'

type ProductDetailDialogProps = {
  product: Product
  choices: { groupName: string; choices: string[] }[]
  toppings: Product[]
  onClose: () => void
  onCustomize: (product: Product) => void
}

export function ProductDetailDialog({ product, choices, toppings, onClose, onCustomize }: ProductDetailDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = `product-detail-title-${product.id}`

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="product-detail-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}
    >
      <article className="product-detail">
        <header className="product-detail__header">
          <p className="product-detail__eyebrow">Thông tin món</p>
          <button type="button" className="customer-icon-link" aria-label="Đóng chi tiết món" onClick={() => dialogRef.current?.close()}>
            <X aria-hidden="true" />
          </button>
        </header>
        <div className="product-detail__content">
          <div className="product-detail__media">
            {product.image_url ? (
              <img src={product.image_url} alt={product.name} />
            ) : (
              <span>Chưa có ảnh món</span>
            )}
          </div>
          <div className="product-detail__information">
            <div>
              <h2 id={titleId}>{product.name}</h2>
              <p className="product-detail__price">{formatVnd(product.base_price)} <span>/ {product.unit}</span></p>
            </div>
            <p className="product-detail__description">
              {product.description || 'Thông tin mô tả hiện chưa có.'}
            </p>
            {choices.length > 0 && (
              <section className="product-detail__options" aria-label="Lựa chọn món">
                <h3>Lựa chọn</h3>
                {choices.map((group) => (
                  <p key={group.groupName}>
                    <strong>{group.groupName}:</strong> {group.choices.join(', ') || 'Chưa có lựa chọn'}
                  </p>
                ))}
              </section>
            )}
            {toppings.length > 0 && (
              <section className="product-detail__options" aria-label="Topping gợi ý">
                <h3>Topping gợi ý</h3>
                <ul>
                  {toppings.map((topping) => (
                    <li key={topping.id}>{topping.name} · {formatVnd(topping.base_price)}</li>
                  ))}
                </ul>
              </section>
            )}
            {!product.is_available && <p className="product-detail__unavailable">Món hiện đang tạm hết.</p>}
          </div>
        </div>
        <footer className="product-detail__footer">
          <Button type="button" variant="outline" onClick={() => dialogRef.current?.close()}>
            Đóng
          </Button>
          <Button
            type="button"
            disabled={!product.is_available}
            onClick={() => onCustomize(product)}
          >
            {product.is_available ? 'Tuỳ chỉnh và thêm vào giỏ' : 'Tạm hết món'}
          </Button>
        </footer>
      </article>
    </dialog>
  )
}
