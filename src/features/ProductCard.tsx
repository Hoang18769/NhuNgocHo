import { formatVnd } from '@/lib/money'
import type { Product } from '@/data/menu'
import { Button } from '@/components/ui/button'

type ProductCardProps = {
  product: Product
  onAdd: (product: Product) => void
}

/** Thẻ món trong lưới menu của C-02. */
export function ProductCard({ product, onAdd }: ProductCardProps) {
  return (
    <article
      className={`product-card ${!product.is_available ? 'product-card--unavailable' : ''}`}
    >
      <div className="product-card__media">
        {product.image_url ? (
          <img src={product.image_url} alt={product.name} loading="lazy" />
        ) : (
          <div className="product-card__placeholder">Ảnh</div>
        )}
        {product.is_featured && <span className="product-card__badge">Best Seller</span>}
        {!product.is_available && (
          <span className="product-card__badge product-card__badge--sold">Hết món</span>
        )}
      </div>
      <div className="product-card__body">
        <h3 className="product-card__name">{product.name}</h3>
        <p className="product-card__desc">{product.description ?? ''}</p>
        <div className="product-card__price-row">
          <span className="product-card__price">{formatVnd(product.base_price)}</span>
          <span className="product-card__unit">{product.unit}</span>
        </div>
        <Button
          type="button"
          variant={!product.is_available ? 'secondary' : 'default'}
          disabled={!product.is_available}
          onClick={() => onAdd(product)}
          className="product-card__add"
        >
          {product.is_available ? 'Thêm vào giỏ' : 'Hết món'}
        </Button>
      </div>
    </article>
  )
}
