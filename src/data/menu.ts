import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'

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

/** Tải toàn bộ dữ liệu menu công khai cho C-02. */
export async function fetchMenuData(): Promise<MenuData> {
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
