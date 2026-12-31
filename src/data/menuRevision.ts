import { supabase } from '@/lib/supabase'

/**
 * Phiên bản menu phía server (D-77): một dòng `menu_revision.id = 1`; trigger
 * trên 7 bảng menu tự tăng khi có thêm/sửa/xoá. Client so số này với bản đã
 * lưu trước khi tải lại toàn bộ menu.
 */
export const MENU_REVISION_ID = 1

export async function fetchMenuRevision(): Promise<number> {
  const { data, error } = await supabase
    .from('menu_revision')
    .select('revision')
    .eq('id', MENU_REVISION_ID)
    .maybeSingle()
  if (error) throw new Error(error.message)
  const revision = Number(data?.revision)
  if (!Number.isFinite(revision)) throw new Error('Không đọc được phiên bản menu.')
  return revision
}
