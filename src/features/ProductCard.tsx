import { formatVnd } from '@/lib/money'
import type { Product } from '@/data/menu'
import { Button } from '@/components/ui/button'

type ProductCardProps = {
  product: Product
  view?: 'grid' | 'list'
  onAdd: (product: Product) => void
  onViewDetails: (product: Product) => void
}

export function ProductCard({ product, view = 'grid', onAdd, onViewDetails }: ProductCardProps) {
  const unavailable = !product.is_available

  return (
    <article className={`product-card product-card--${view}${unavailable ? ' product-card--unavailable' : ''}`}>
      <button
        type="button"
        className="product-card__media-button"
        onClick={() => onViewDetails(product)}
        aria-label={`Xem chi tiết ${product.name}`}
      >
        <span className="product-card__media">
          {product.image_url ? (
            <img src={product.image_url} alt="" loading="lazy" />
          ) : (
            <span className="product-card__placeholder" aria-hidden="true">Chưa có ảnh</span>
          )}
          {product.is_featured && <span className="product-card__badge">Bán chạy</span>}
          {unavailable && <span className="product-card__badge product-card__badge--sold">Hết món</span>}
        </span>
      </button>
      <div className="product-card__body">
        <h3 className="product-card__name">
          <button type="button" className="product-card__name-button" onClick={() => onViewDetails(product)}>
            {product.name}
          </button>
        </h3>
        {product.description && <p className="product-card__desc">{product.description}</p>}
        <div className="product-card__price-row">
          <span className="product-card__price">{formatVnd(product.base_price)}</span>
          <span className="product-card__unit">/ {product.unit}</span>
        </div>
        <div className="product-card__actions">
          <Button
            type="button"
            variant={unavailable ? 'secondary' : 'default'}
            disabled={unavailable}
            onClick={() => onAdd(product)}
            className="product-card__add"
          >
            {unavailable ? 'Tạm hết món' : 'Thêm vào giỏ'}
          </Button>
        </div>
      </div>
    </article>
  )
}
