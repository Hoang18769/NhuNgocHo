import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { addFavorite, fetchFavorites, removeFavorite } from '@/data/customerActivity'
import { notifyError, notifySuccess } from '@/lib/notify'
import { getCurrentCustomer } from '@/data/customerAuth'
import { FAVORITES_KEY, readStoredFavorites } from './cartModel'

/**
 * Món yêu thích ở C-02 / C-17 / C-11.
 *
 * BR-58: khách **đã đăng nhập** lưu yêu thích trên tài khoản (bảng
 * `customer_favorites`), nên mở máy khác vẫn thấy. BR-52: khách **vãng lai** không
 * có tài khoản nên chỉ lưu ở máy — đúng phạm vi của họ, và không bị coi là lỗi.
 *
 * Hai nguồn không trộn vào nhau: khi đã đăng nhập thì localStorage bị bỏ qua để
 * tim trên thẻ món khớp đúng với màn C-11.
 */
export function useFavorites() {
  const [ids, setIds] = useState<number[]>(readStoredFavorites)
  const [mode, setMode] = useState<'checking' | 'account' | 'device'>('checking')
  const [error, setError] = useState<string | null>(null)
  const signedIn = useRef(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const customer = await getCurrentCustomer()
        if (cancelled) return
        if (!customer) {
          setMode('device')
          return
        }
        signedIn.current = true
        const rows = await fetchFavorites()
        if (cancelled) return
        setIds(rows.map((row) => row.id))
        setMode('account')
      } catch {
        if (cancelled) return
        // Đọc DB lỗi thì vẫn dùng được ở mức máy, không chặn xem thực đơn.
        setMode('device')
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  // Chỉ ghi localStorage ở chế độ máy; tài khoản đã có DB làm nguồn đúng.
  useEffect(() => {
    if (mode !== 'device') return
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids))
    } catch {
      // Trình duyệt chặn localStorage: vẫn giữ trong phiên.
    }
  }, [ids, mode])

  const isFavorite = useCallback((id: number) => ids.includes(id), [ids])

  const toggleFavorite = useCallback(
    async (id: number) => {
      const wasFavorite = ids.includes(id)
      setError(null)

      // Cập nhật lạc quan để tim đổi ngay khi chạm (BR-58: bất cứ lúc nào).
      setIds((prev) => (wasFavorite ? prev.filter((x) => x !== id) : [...prev, id]))

      if (mode === 'device') {
        notifySuccess(wasFavorite ? 'Đã bỏ yêu thích.' : 'Đã thêm vào yêu thích.')
        return
      }

      try {
        if (wasFavorite) await removeFavorite(id)
        else await addFavorite(id)
        notifySuccess(wasFavorite ? 'Đã bỏ yêu thích.' : 'Đã thêm vào yêu thích.')
      } catch {
        // Ghi hỏng thì trả tim về trạng thái thật, không để giao diện nói dối.
        setIds((prev) => (wasFavorite ? [...prev, id] : prev.filter((x) => x !== id)))
        const msg = 'Chưa lưu được vào tài khoản. Bạn thử lại giúp quán nhé.'
        setError(msg)
        notifyError(msg)
      }
    },
    [ids, mode],
  )

  return { ids, isFavorite, toggleFavorite, mode, error }
}

/** Số món đã lưu, dùng cho huy hiệu trên thanh dưới (nếu cần). */
export function useFavoriteCount(): number {
  const [count, setCount] = useState(0)
  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const customer = await getCurrentCustomer()
        if (cancelled) return
        if (!customer) {
          setCount(readStoredFavorites().length)
          return
        }
        const rows = await fetchFavorites()
        if (!cancelled) setCount(rows.length)
      } catch {
        if (!cancelled) setCount(0)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])
  return count
}

/** Nghe thay đổi yêu thích của chính khách để C-11 và C-02 khớp nhau tức thì. */
export function subscribeFavorites(onChange: () => void): () => void {
  const channel = supabase
    .channel('customer-favorites')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'customer_favorites' },
      () => onChange(),
    )
    .subscribe()
  return () => {
    void supabase.removeChannel(channel)
  }
}
