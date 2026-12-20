import { Heart, Image as ImageIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatVnd } from '@/lib/money'
import type { Product } from '@/data/menu'
import { Button } from '@/components/ui/button'

type ProductCardProps = {
  product: Product
  onAdd: (product: Product) => void
  view?: 'grid' | 'list'
  onViewDetails?: (product: Product) => void
  /** Giá thấp nhất khi món có nhiều size/nhiều giá; bằng `base_price` thì không đổi. */
  fromPrice?: number
  /** Món này có nhiều mức giá (spec C-02: hiện "từ X"). */
  hasMultiplePrices?: boolean
  isFavorite?: boolean
  onToggleFavorite?: (productId: number) => void
  onProductNavigate?: () => void
}

/** Thẻ món trong lưới menu của C-02. */
export function ProductCard({
  product,
  onAdd,
  fromPrice,
  hasMultiplePrices,
  isFavorite,
  onToggleFavorite,
  onProductNavigate,
  view = 'grid',
}: ProductCardProps) {
  const price = fromPrice ?? product.base_price

  return (
    <article
      className={`product-card${view === 'list' ? ' product-card--list' : ''}${!product.is_available ? ' product-card--unavailable' : ''}`}
    >
      <div className="product-card__media">
        <Link
          to={`/menu/${product.id}`}
          className="product-card__media-link"
          onClick={onProductNavigate}
        >
          {product.image_url ? (
            <img src={product.image_url} alt={product.name} loading="lazy" />
          ) : (
            <div className="product-card__placeholder">
              <ImageIcon aria-hidden="true" />
              <span>Chưa có ảnh</span>
            </div>
          )}
        </Link>
        {product.is_featured && <span className="product-card__badge">Best Seller</span>}
        {!product.is_available && (
          <span className="product-card__badge product-card__badge--sold">Hết món</span>
        )}
        {/* Trái tim yêu thích (C-02/C-11). Khách chưa đăng nhập được mời đăng nhập. */}
        {onToggleFavorite ? (
          <button
            type="button"
            className={`product-card__fav ${isFavorite ? 'is-on' : ''}`}
            onClick={() => onToggleFavorite(product.id)}
            aria-pressed={Boolean(isFavorite)}
            aria-label={
              isFavorite ? `Bỏ yêu thích ${product.name}` : `Yêu thích ${product.name}`
            }
          >
            <Heart aria-hidden="true" fill={isFavorite ? 'currentColor' : 'none'} />
          </button>
        ) : null}
      </div>
      <div className="product-card__body">
        {/* Tên/ảnh mở Product Detail; "Thêm vào giỏ" vẫn mở sheet tại chỗ. */}
        <Link
          to={`/menu/${product.id}`}
          className="product-card__details"
          onClick={onProductNavigate}
        >
          <h3 className="product-card__name">{product.name}</h3>
          <p className="product-card__desc">{product.description ?? ''}</p>
          <div className="product-card__price-row">
            <span className="product-card__price">
              {hasMultiplePrices ? `từ ${formatVnd(price)}` : formatVnd(price)}
            </span>
            <span className="product-card__unit">{product.unit}</span>
          </div>
        </Link>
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
