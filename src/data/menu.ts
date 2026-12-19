import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'
import { cachedFetch } from './cache'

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

/** Menu ít đổi; realtime báo bảng nào đổi thì cache tự cũ đi. */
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
 * Dùng cache: mở lại màn trong TTL mà menu chưa đổi thì không gọi API.
 * Giá thật vẫn do server tính khi đặt (NFR-01), nên cache không đổi giá.
 */
export async function fetchMenuData(): Promise<MenuData> {
  return cachedFetch('menu:public', loadMenuData, {
    tables: MENU_TABLES,
    ttlMs: MENU_TTL_MS,
    persist: true,
  })
}
