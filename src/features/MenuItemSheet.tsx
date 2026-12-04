import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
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
  toppingQuantities: Record<number, number>
  note: string
  onToppingQuantityChange: (productId: number, quantity: number) => void
  onNoteChange: (note: string) => void
  resolved: VariantChoice[] | null
  unitPrice: number
  onToggleChoice: (choiceId: number, groupId: number, groupMax: number) => void
  onQuantityChange: (updater: (quantity: number) => number) => void
  onClose: () => void
  onAdd: () => void
}

export function MenuItemSheet({
  product,
  groups,
  toppings,
  choiceIds,
  quantity,
  toppingQuantities,
  note,
  onToppingQuantityChange,
  onNoteChange,
  resolved,
  unitPrice,
  onToggleChoice,
  onQuantityChange,
  onClose,
  onAdd,
}: MenuItemSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = `menu-item-title-${product.id}`

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}
    >
      <article className="sheet">
        <header className="sheet__header">
          <h2 className="sheet__title" id={titleId}>Tuỳ chỉnh món</h2>
          <button type="button" className="customer-icon-link" aria-label="Đóng tuỳ chỉnh" onClick={() => dialogRef.current?.close()}>
            <X aria-hidden="true" />
          </button>
        </header>
        <div className="sheet__product-heading">
          <strong>{product.name}</strong>
          <span>{formatVnd(product.base_price)} / {product.unit}</span>
        </div>
        {product.image_url ? (
          <div className="sheet__media">
            <img src={product.image_url} alt={product.name} />
          </div>
        ) : null}
        {product.description && <p className="sheet__desc">{product.description}</p>}

        <div className="sheet__options">
          {groups.map((group) => {
            const choicesInGroup = new Set(group.choices.map((choice) => choice.id))
            const selectedCount = choiceIds.filter((id) => choicesInGroup.has(id)).length
            return (
              <fieldset key={group.id} className="variant-group">
                <legend className="variant-group__title">{group.name}</legend>
                <div className="variant-group__choices">
                  {group.choices.map((choice) => {
                    const selected = choiceIds.includes(choice.id)
                    const atLimit = group.max_select > 1 && selectedCount >= group.max_select && !selected
                    const unavailable = !choice.is_available || atLimit
                    return (
                      <label
                        key={choice.id}
                        className={`variant-choice${selected ? ' selected' : ''}${unavailable ? ' disabled' : ''}`}
                      >
                        <input
                          type={group.max_select === 1 ? 'radio' : 'checkbox'}
                          name={`variant-${group.id}`}
                          value={String(choice.id)}
                          checked={selected}
                          disabled={unavailable}
                          onChange={() => onToggleChoice(choice.id, group.id, group.max_select)}
                        />
                        <span className="variant-choice__name">{choice.name}</span>
                        {choice.price_delta !== 0 && (
                          <span className="variant-choice__delta">
                            {choice.price_delta > 0 ? '+' : '−'}{formatVnd(Math.abs(choice.price_delta))}
                          </span>
                        )}
                      </label>
                    )
                  })}
                </div>
                <p className="variant-group__note">Chọn từ {group.min_select} đến {group.max_select} lựa chọn.</p>
              </fieldset>
            )
          })}

          {toppings.length > 0 && (
            <section className="variant-group" aria-labelledby="topping-suggestions-title">
              <h3 className="variant-group__title" id="topping-suggestions-title">Topping gợi ý</h3>
              <p className="variant-group__note">Topping tính riêng theo số lượng.</p>
              <ul className="topping-suggestions">
                {toppings.map((topping) => (
                  <li key={topping.id}>
                    <span>{topping.name}<small>{formatVnd(topping.base_price)} / phần</small></span>
                    <div className="receipt-quantity" aria-label={`Số lượng ${topping.name}`}>
                      <button type="button" aria-label={`Giảm ${topping.name}`} disabled={!toppingQuantities[topping.id]} onClick={() => onToppingQuantityChange(topping.id, Math.max(0, (toppingQuantities[topping.id] ?? 0) - 1))}>−</button>
                      <output>{toppingQuantities[topping.id] ?? 0}</output>
                      <button type="button" aria-label={`Tăng ${topping.name}`} disabled={!topping.is_available} onClick={() => onToppingQuantityChange(topping.id, Math.min(99, (toppingQuantities[topping.id] ?? 0) + 1))}>+</button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <label className="sheet__note-field">
          <span>Ghi chú cho món <span className="sheet__note-hint">(có thể khiến quán cần duyệt đơn)</span></span>
          <textarea value={note} maxLength={500} onChange={(event) => onNoteChange(event.target.value)} placeholder="Ví dụ: ít cay, không hành" rows={2} />
        </label>

        <footer className="sheet__footer">
          <div className="sheet__qty" aria-label="Số lượng">
            <button type="button" className="sheet__qty-btn" aria-label="Giảm số lượng" onClick={() => onQuantityChange((current) => Math.max(1, current - 1))}>−</button>
            <output className="sheet__qty-value" aria-live="polite">{quantity}</output>
            <button type="button" className="sheet__qty-btn" aria-label="Tăng số lượng" onClick={() => onQuantityChange((current) => current + 1)}>+</button>
          </div>
          <Button
            type="button"
            className="sheet__add"
            disabled={!resolved}
            onClick={onAdd}
          >
            Thêm vào giỏ · {formatVnd(unitPrice * quantity)}
          </Button>
        </footer>
      </article>
    </dialog>
  )
}
