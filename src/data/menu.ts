import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'
import { cachedByRevision } from './cache'
import { fetchMenuRevision } from './menuRevision'

export type Category = Database['public']['Tables']['categories']['Row']
export type Product = Database['public']['Tables']['products']['Row']
export type VariantGroup = Database['public']['Tables']['variant_groups']['Row']
export type VariantChoice = Database['public']['Tables']['variant_choices']['Row']
export type ToppingSuggestion =
  Database['public']['Tables']['product_topping_suggestions']['Row']

export type MenuData = {
  categories: Category[]
  products: Product[]
  variantGroups: VariantGroup[]
  variantChoices: VariantChoice[]
  toppingSuggestions: ToppingSuggestion[]
}

export const MENU_TABLES = [
  'categories',
  'products',
  'variant_groups',
  'variant_choices',
  'product_topping_suggestions',
] as const

/** Khoá so sánh tên nhóm (bỏ khoảng trắng hai đầu, không phân biệt hoa thường). */
export function groupNameKey(name: string): string {
  return name.trim().toLowerCase()
}

/**
 * FR-37a / D-47: nhóm lựa chọn áp cho một món gồm:
 *  - nhóm riêng của món (kể cả nhóm tùy chỉnh riêng), và
 *  - nhóm chung của danh mục, TRỪ nhóm chung bị nhóm riêng trùng tên thay thế.
 * Nhóm riêng hiển thị trước, sau đó nhóm chung; trong mỗi loại theo sort_order rồi id.
 */
export function variantGroupsForProduct(
  groups: VariantGroup[],
  product: Pick<Product, 'id' | 'category_id'>,
): VariantGroup[] {
  const byOrder = (a: VariantGroup, b: VariantGroup) =>
    a.sort_order - b.sort_order || a.id - b.id
  const own = groups.filter((group) => group.product_id === product.id).sort(byOrder)
  const ownNames = new Set(own.map((group) => groupNameKey(group.name)))
  const shared = groups
    .filter(
      (group) =>
        group.category_id != null &&
        group.category_id === product.category_id &&
        !ownNames.has(groupNameKey(group.name)),
    )
    .sort(byOrder)
  return [...own, ...shared]
}

/** Dự phòng khi không đọc được revision server; bình thường so revision trước khi tải. */
const MENU_TTL_MS = 5 * 60_000

async function loadMenuData(): Promise<MenuData> {
  const [cats, prods, groups, choices, suggestions] = await Promise.all([
    supabase.from('categories').select('*').eq('is_active', true).order('sort_order'),
    supabase.from('products').select('*').eq('is_active', true).order('sort_order'),
    supabase.from('variant_groups').select('*').order('sort_order'),
    supabase.from('variant_choices').select('*').order('sort_order'),
    supabase.from('product_topping_suggestions').select('*').order('sort_order'),
  ])
  if (cats.error) throw cats.error
  if (prods.error) throw prods.error
  if (groups.error) throw groups.error
  if (choices.error) throw choices.error
  if (suggestions.error) throw suggestions.error
  return {
    categories: cats.data ?? [],
    products: prods.data ?? [],
    variantGroups: groups.data ?? [],
    variantChoices: choices.data ?? [],
    toppingSuggestions: suggestions.data ?? [],
  }
}

/**
 * Toàn bộ dữ liệu menu công khai cho C-02, C-17, giỏ và đặt lại.
 * D-77: hỏi revision server (một truy vấn nhỏ); chỉ tải lại toàn bộ menu khi
 * revision server mới hơn bản đã lưu. Giá thật vẫn do server tính khi đặt
 * (NFR-01), nên cache không đổi giá.
 */
export async function fetchMenuData(): Promise<MenuData> {
  return cachedByRevision('menu:public', loadMenuData, {
    tables: MENU_TABLES,
    ttlMs: MENU_TTL_MS,
    persist: true,
    getServerRevision: fetchMenuRevision,
  })
}
