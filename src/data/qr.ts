import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'

export type QrKeyHistoryRow = Pick<
  Database['public']['Tables']['qr_key_history']['Row'],
  'id' | 'action' | 'changed_at' | 'changed_by_name'
>

/** Token của mã QR quán đang bật; không có thì null. */
export async function fetchActiveShopQrToken(): Promise<string | null> {
  const { data, error } = await supabase
    .from('qr_codes')
    .select('token')
    .eq('purpose', 'shop')
    .eq('is_active', true)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data?.token ?? null
}

/** Lịch sử tạo/đổi khoá QR; chỉ đọc thời điểm, hành động, người đổi (BR-43). */
export async function fetchQrKeyHistory(limit = 20): Promise<QrKeyHistoryRow[]> {
  const { data, error } = await supabase
    .from('qr_key_history')
    .select('id, action, changed_at, changed_by_name')
    .order('changed_at', { ascending: false })
    .limit(limit)
  if (error) throw new Error(error.message)
  return data ?? []
}

/** Đổi khoá QR: server xoá token cũ, tạo token mới và ghi lịch sử. */
export async function rotateShopQr(): Promise<void> {
  const { error } = await supabase.rpc('admin_create_shop_qr')
  if (error) throw new Error(error.message)
}
