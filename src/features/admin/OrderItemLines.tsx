import type { OrderItemWithVariants } from '@/data/orders'

/** "Size L · Sốt cay" — lựa chọn đã chụp lúc đặt, không đọc lại menu hiện tại. */
export function variantSummary(item: OrderItemWithVariants): string {
  return item.variants
    .map((variant) => variant.choice_name)
    .filter(Boolean)
    .join(' · ')
}

type OrderItemLinesProps = {
  items: OrderItemWithVariants[]
  /** Hiện topping thụt lề dưới món cha (BR-01). */
  showToppings?: boolean
}

/**
 * Dòng món của một đơn. Admin phải thấy đủ lựa chọn và topping mới làm bếp được
 * (FR-23, FR-26). Topping là dòng con riêng nên hiện thụt lề, không gộp vào cha.
 */
export function OrderItemLines({ items, showToppings = true }: OrderItemLinesProps) {
  return (
    <ul className="admin-field__hint" style={{ margin: 0, paddingLeft: '18px' }}>
      {items.map((item) => {
        const choices = variantSummary(item)
        return (
          <li key={item.id}>
            {item.quantity} × {item.product_name}
            {choices ? <span className="admin-field__hint"> ({choices})</span> : null}
            {item.note ? <span className="admin-field__hint"> — {item.note}</span> : null}
            {showToppings && item.toppings.length > 0 ? (
              <ul style={{ margin: 0, paddingLeft: '16px', listStyle: 'circle' }}>
                {item.toppings.map((topping) => (
                  <li key={topping.id}>
                    + {topping.quantity} × {topping.product_name}
                    {topping.note ? <span className="admin-field__hint"> — {topping.note}</span> : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}
