import { supabase } from '@/lib/supabase'
import type { CartChoice, NewCartLine } from '@/features/cartModel'
import { fetchMenuData, variantGroupsForProduct } from './menu'
import type { MenuData } from './menu'

/** Một dòng `order_items` đã đặt, kèm lựa chọn variant đã chọn lúc đó. */
export type ReorderItemRow = {
  id: number
  parent_item_id: number | null
  product_id: number | null
  product_name: string
  unit: string
  quantity: number
  note: string | null
  variants?:
    | { choice_id: number | null; group_name: string; choice_name: string }[]
    | null
}

export type ReorderResult = {
  lines: NewCartLine[]
  /** Món không còn bán (đã ẩn/ngừng bán) nên bỏ khỏi giỏ. */
  skipped: string[]
  /** Món vẫn giữ nhưng mất một lựa chọn/topping; khách nên xem lại trước khi gửi. */
  warnings: string[]
}

/**
 * FR-13: dựng lại giỏ từ một đơn cũ **theo giá hiện tại**.
 *
 * Giá, tên, ảnh lấy từ menu đang bán chứ không chép giá cũ trong đơn; lựa chọn
 * variant/topping tra lại theo `choice_id` (hoặc theo tên nếu món đã tạo lại
 * lựa chọn), bỏ những cái đã hết. Không tự gửi đơn — khách vẫn đi qua C-05 để
 * `validate_cart` và `place_order` kiểm lần cuối.
 */
export function buildReorderLines(rows: ReorderItemRow[], menu: MenuData): ReorderResult {
  const products = new Map(menu.products.map((product) => [product.id, product]))
  const choices = new Map(menu.variantChoices.map((choice) => [choice.id, choice]))

  const childrenOf = new Map<number, ReorderItemRow[]>()
  for (const row of rows) {
    if (row.parent_item_id == null) continue
    const list = childrenOf.get(row.parent_item_id) ?? []
    list.push(row)
    childrenOf.set(row.parent_item_id, list)
  }

  const lines: NewCartLine[] = []
  const skipped: string[] = []
  const warnings: string[] = []

  for (const row of rows) {
    if (row.parent_item_id != null) continue

    const product = row.product_id == null ? undefined : products.get(row.product_id)
    if (!product) {
      skipped.push(row.product_name)
      continue
    }

    const picked: CartChoice[] = []

    for (const variant of row.variants ?? []) {
      const group = variantGroupsForProduct(menu.variantGroups, product).find(
        (item) => item.name === variant.group_name,
      )

      let choice = variant.choice_id == null ? undefined : choices.get(variant.choice_id)
      // `choice_id` có thể trỏ sang nhóm khác nếu món đã đổi cấu hình.
      if (choice && group && choice.group_id !== group.id) choice = undefined
      if (!choice && group) {
        choice = menu.variantChoices.find(
          (item) => item.group_id === group.id && item.name === variant.choice_name,
        )
      }

      if (!choice || !choice.is_available) {
        warnings.push(`${product.name}: không còn lựa chọn “${variant.group_name}: ${variant.choice_name}”`)
        continue
      }

      picked.push({
        id: choice.id,
        name: choice.name,
        priceDelta: choice.price_delta,
        kind: 'variant',
      })
    }

    for (const child of childrenOf.get(row.id) ?? []) {
      const topping = child.product_id == null ? undefined : products.get(child.product_id)
      if (!topping) {
        warnings.push(`${product.name}: không còn topping “${child.product_name}”`)
        continue
      }
      picked.push({
        id: topping.id,
        name: topping.name,
        priceDelta: topping.base_price,
        kind: 'topping',
        quantity: child.quantity,
      })
    }

    lines.push({
      productId: product.id,
      name: product.name,
      unit: product.unit,
      imageUrl: product.image_url,
      basePrice: product.base_price,
      choices: picked,
      quantity: row.quantity,
      note: row.note ?? '',
    })
  }

  return { lines, skipped, warnings }
}

/** Đọc đơn của chính khách (RLS `own_select`) rồi dựng giỏ theo giá hiện tại. */
export async function fetchReorderLines(orderId: number): Promise<ReorderResult> {
  const { data, error } = await supabase
    .from('order_items')
    .select(
      'id, parent_item_id, product_id, product_name, unit, quantity, note, variants:order_item_variants(choice_id, group_name, choice_name)',
    )
    .eq('order_id', orderId)
    .order('id')
  if (error) throw new Error(error.message)

  const menu = await fetchMenuData()
  return buildReorderLines((data ?? []) as ReorderItemRow[], menu)
}
