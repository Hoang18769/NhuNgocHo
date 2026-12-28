import { supabase } from '@/lib/supabase'

/**
 * FR-50 (D-58): hàng "Món nhanh" của A-16 lưu trong bảng `quick_order_items`
 * (chỉ admin đọc/ghi nhờ RLS + grant). Mỗi dòng là một món đã ghim.
 */
export async function fetchQuickOrderItems(): Promise<number[]> {
  const { data, error } = await supabase
    .from('quick_order_items')
    .select('product_id')
    .order('created_at', { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []).map((row) => row.product_id)
}

/** Ghim thêm một món; ghim lại món đã có thì bỏ qua (không lỗi, không trùng). */
export async function addQuickOrderItem(productId: number): Promise<void> {
  const { error } = await supabase
    .from('quick_order_items')
    .upsert({ product_id: productId }, { onConflict: 'product_id', ignoreDuplicates: true })
  if (error) throw new Error(error.message)
}

/** Bỏ ghim một món khỏi hàng Món nhanh (không xoá món — S-12). */
export async function removeQuickOrderItem(productId: number): Promise<void> {
  const { error } = await supabase
    .from('quick_order_items')
    .delete()
    .eq('product_id', productId)
  if (error) throw new Error(error.message)
}
