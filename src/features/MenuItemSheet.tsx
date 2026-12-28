import { useEffect, useId, useRef } from 'react'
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
  /** Số lượng từng topping đã chọn. Topping không có trong map là chưa chọn. */
  toppingCounts: Record<number, number>
  quantity: number
  note: string
  resolved: VariantChoice[] | null
  /** Tên các nhóm variant còn thiếu lựa chọn (để chỉ rõ vì sao khoá nút Thêm). */
  missingGroups: string[]
  /** Thành tiền cả dòng: (gốc + biến thể) × số lượng + topping. */
  lineTotal: number
  onToggleChoice: (choiceId: number) => void
  onToppingCount: (toppingId: number, delta: number) => void
  onQuantityChange: (updater: (quantity: number) => number) => void
  onNoteChange: (note: string) => void
  onClose: () => void
  onAdd: () => void
}

/** C-03 — Bottom sheet thêm món, dùng bên trong C-02. */
export function MenuItemSheet({
  product,
  groups,
  toppings,
  choiceIds,
  toppingCounts,
  quantity,
  note,
  resolved,
  missingGroups,
  lineTotal,
  onToggleChoice,
  onToppingCount,
  onQuantityChange,
  onNoteChange,
  onClose,
  onAdd,
}: MenuItemSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const previousOverflow = document.body.style.overflow
    const scrollHost = dialog.closest<HTMLElement>('.app-shell__main')
    const previousScrollOverflow = scrollHost?.style.overflowY
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    document.body.style.overflow = 'hidden'
    if (scrollHost) scrollHost.style.overflowY = 'hidden'
    if (!dialog.open) dialog.showModal()
    return () => {
      document.body.style.overflow = previousOverflow
      if (scrollHost) scrollHost.style.overflowY = previousScrollOverflow ?? ''
      if (dialog.open) dialog.close()
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="sheet sheet--menu-item"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="sheet__header">
        <h2 className="sheet__title" id={titleId}>{product.name}</h2>
        <button type="button" className="sheet__close" onClick={onClose} aria-label="Đóng">
          ×
        </button>
      </div>

        {/* Chỉ phần này cuộn; header và footer luôn nằm trong khung màn hình. */}
        <div className="sheet__body">
          <div className="sheet__media">
            {product.image_url ? (
              <img src={product.image_url} alt={product.name} />
            ) : (
              <div className="sheet__placeholder">Ảnh</div>
            )}
          </div>
          <p className="sheet__desc" id={descriptionId}>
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
                        onChange={() => onToggleChoice(choice.id)}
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
                {group.min_select === 1 && group.max_select === 1
                  ? 'Chọn 1 lựa chọn.'
                  : `Chọn từ ${group.min_select} đến ${group.max_select} lựa chọn.`}
              </p>
            </section>
          ))}

          {toppings.length > 0 && (
            <section className="variant-group">
              <h4 className="variant-group__title">Topping gợi ý</h4>
              <div className="variant-group__choices">
                {toppings.map((t) => {
                  const count = toppingCounts[t.id] ?? 0
                  return (
                    <div
                      key={t.id}
                      className={`topping-row ${count > 0 ? 'selected' : ''}`}
                    >
                      <label className="topping-row__label">
                        <input
                          type="checkbox"
                          checked={count > 0}
                          onChange={() => onToppingCount(t.id, count > 0 ? -count : 1)}
                        />
                        <span className="variant-choice__name">{t.name}</span>
                        <span className="variant-choice__delta">
                          +{formatVnd(t.base_price)}
                        </span>
                      </label>

                      {/* Số lượng riêng cho từng topping (spec C-03). */}
                      {count > 0 ? (
                        <span className="topping-row__qty">
                          <button
                            type="button"
                            className="topping-row__btn"
                            onClick={() => onToppingCount(t.id, -1)}
                            aria-label={`Bớt ${t.name}`}
                          >
                            −
                          </button>
                          <span aria-label={`Số lượng ${t.name}`}>{count}</span>
                          <button
                            type="button"
                            className="topping-row__btn"
                            onClick={() => onToppingCount(t.id, 1)}
                            aria-label={`Thêm ${t.name}`}
                          >
                            +
                          </button>
                        </span>
                      ) : null}
                    </div>
                  )
                })}
              </div>
              <p className="variant-group__note">Topping tính riêng theo giá từng món.</p>
            </section>
          )}

          <section className="variant-group">
            <h4 className="variant-group__title">Ghi chú</h4>
            <textarea
              className="sheet__note"
              maxLength={200}
              placeholder="Ví dụ: không cay, thêm sốt…"
              value={note}
              onChange={(event) => onNoteChange(event.target.value)}
              aria-label="Ghi chú cho món"
            />
          </section>
        </div>

        <div className="sheet__footer">
          {/* Nói rõ vì sao nút Thêm bị khoá thay vì để nút mờ vô cớ. */}
          {resolved === null && missingGroups.length > 0 ? (
            <p className="sheet__missing" role="status">
              Chọn đủ: {missingGroups.join(', ')}
            </p>
          ) : null}
          <div className="sheet__footer-row">
            <div className="sheet__qty">
              <button
                type="button"
                className="sheet__qty-btn"
                onClick={() => onQuantityChange((q) => Math.max(1, q - 1))}
                aria-label="Bớt một"
              >
                −
              </button>
              <span className="sheet__qty-value">{quantity}</span>
              <button
                type="button"
                className="sheet__qty-btn"
                onClick={() => onQuantityChange((q) => q + 1)}
                aria-label="Thêm một"
              >
                +
              </button>
            </div>
            <Button
              type="button"
              className="sheet__add"
              disabled={!resolved}
              onClick={onAdd}
            >
              Thêm — {formatVnd(lineTotal)}
            </Button>
          </div>
        </div>
    </dialog>
  )
}
