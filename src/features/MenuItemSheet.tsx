import { formatVnd } from '@/lib/money'
import type { Product, VariantChoice } from '@/data/menu'
import { Button } from '@/components/ui/button'

type MenuItemGroup = {
  id: number
  name: string
  min_select: number
  max_select: number
  choices: {
    id: number
    group_id: number
    name: string
    price_delta: number
    is_default: boolean
    is_available: boolean
    sort_order: number
  }[]
}

type MenuItemSheetProps = {
  product: Product
  groups: MenuItemGroup[]
  toppings: Product[]
  choiceIds: number[]
  quantity: number
  resolved: VariantChoice[] | null
  unitPrice: number
  onToggleChoice: (choiceId: number, groupMax: number) => void
  onQuantityChange: (updater: (quantity: number) => number) => void
  onClose: () => void
  onAdd: () => void
}

/** C-03 — Bottom sheet thêm món, dùng bên trong C-02. */
export function MenuItemSheet({
  product,
  groups,
  toppings,
  choiceIds,
  quantity,
  resolved,
  unitPrice,
  onToggleChoice,
  onQuantityChange,
  onClose,
  onAdd,
}: MenuItemSheetProps) {
  return (
    <div className="sheet-overlay" onClick={onClose} aria-hidden="true">
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet__header">
          <h2 className="sheet__title">{product.name}</h2>
          <button type="button" className="sheet__close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="sheet__media">
          {product.image_url ? (
            <img src={product.image_url} alt={product.name} />
          ) : (
            <div className="sheet__placeholder">Ảnh</div>
          )}
        </div>
        <p className="sheet__desc">
          {product.description || 'Món ngon tại quán Như Ngọc Hồ.'}
        </p>

        {groups.map((group) => (
          <section key={group.id} className="variant-group">
            <h4 className="variant-group__title">{group.name}</h4>
            <div className="variant-group__choices">
              {group.choices.map((choice) => {
                const selected = choiceIds.includes(choice.id)
                return (
                  <label
                    key={choice.id}
                    className={`variant-choice ${selected ? 'selected' : ''} ${
                      !choice.is_available ? 'disabled' : ''
                    }`}
                  >
                    <input
                      type={group.max_select === 1 ? 'radio' : 'checkbox'}
                      name={`variant-${group.id}`}
                      value={String(choice.id)}
                      checked={selected}
                      disabled={!choice.is_available}
                      onChange={() => onToggleChoice(choice.id, group.max_select)}
                    />
                    <span className="variant-choice__name">{choice.name}</span>
                    {choice.price_delta > 0 && (
                      <span className="variant-choice__delta">
                        +{formatVnd(choice.price_delta)}
                      </span>
                    )}
                  </label>
                )
              })}
            </div>
            <p className="variant-group__note">
              Chọn từ {group.min_select} đến {group.max_select} lựa chọn.
            </p>
          </section>
        ))}

        {toppings.length > 0 && (
          <section className="variant-group">
            <h4 className="variant-group__title">Topping gợi ý</h4>
            <div className="variant-group__choices">
              {toppings.map((t) => (
                <label key={t.id} className="variant-choice">
                  <input type="checkbox" value={String(t.id)} readOnly />
                  <span className="variant-choice__name">{t.name}</span>
                </label>
              ))}
            </div>
          </section>
        )}

        <div className="sheet__footer">
          <div className="sheet__qty">
            <button
              type="button"
              className="sheet__qty-btn"
              onClick={() => onQuantityChange((q) => Math.max(1, q - 1))}
            >
              −
            </button>
            <span className="sheet__qty-value">{quantity}</span>
            <button
              type="button"
              className="sheet__qty-btn"
              onClick={() => onQuantityChange((q) => q + 1)}
            >
              +
            </button>
          </div>
          <Button
            type="button"
            className="sheet__add w-full"
            disabled={!resolved}
            onClick={onAdd}
          >
            Thêm vào giỏ — {formatVnd(unitPrice)}
          </Button>
        </div>
      </div>
    </div>
  )
}
