import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { addFavorite, fetchFavorites, removeFavorite } from '@/data/customerActivity'
import { notifyError, notifyInfo, notifySuccess } from '@/lib/notify'
import { getCurrentCustomer } from '@/data/customerAuth'

/**
 * Món yêu thích ở C-02 / C-17 / C-11 (FR-20, BR-58).
 *
 * Chỉ khách **đã đăng nhập** mới có yêu thích: dữ liệu nằm trong
 * `customer_favorites` nên mở máy khác vẫn thấy. Khách **vãng lai** không có
 * yêu thích (BR-52), nên bấm tim sẽ được mời đăng nhập rồi quay lại đúng trang
 * đang xem thay vì báo "đã thêm" mà không lưu được gì.
 */
export function useFavorites() {
  const [ids, setIds] = useState<number[]>([])
  const [mode, setMode] = useState<'checking' | 'account' | 'guest'>('checking')
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const customer = await getCurrentCustomer()
        if (cancelled) return
        if (!customer) {
          setMode('guest')
          return
        }
        try {
          const rows = await fetchFavorites()
          if (cancelled) return
          setIds(rows.map((row) => row.id))
        } catch {
          if (cancelled) return
          // Đã đăng nhập nhưng đọc DB lỗi: vẫn coi là tài khoản để lần bấm sau
          // thử ghi lại, không đẩy khách sang màn đăng nhập.
          setError('Chưa tải được món yêu thích đã lưu.')
        }
        setMode('account')
      } catch {
        if (cancelled) return
        setError('Chưa kiểm tra được đăng nhập.')
        setMode('guest')
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const isFavorite = useCallback((id: number) => ids.includes(id), [ids])

  const toggleFavorite = useCallback(
    async (id: number) => {
      if (mode === 'checking') {
        notifyInfo('Đang kiểm tra đăng nhập, bạn chờ một chút nhé.')
        return
      }

      // BR-52/BR-58: vãng lai không có yêu thích, phải đăng nhập trước.
      if (mode === 'guest') {
        notifyInfo('Đăng nhập để lưu món yêu thích nhé.')
        const returnTo = `${location.pathname}${location.search}`
        navigate(`/login?returnTo=${encodeURIComponent(returnTo)}`)
        return
      }

      const wasFavorite = ids.includes(id)
      setError(null)

      // Cập nhật lạc quan để tim đổi ngay khi chạm (BR-58: bất cứ lúc nào).
      setIds((prev) => (wasFavorite ? prev.filter((x) => x !== id) : [...prev, id]))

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
    [ids, location.pathname, location.search, mode, navigate],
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
        // Vãng lai không có yêu thích (BR-52).
        if (!customer) {
          setCount(0)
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
