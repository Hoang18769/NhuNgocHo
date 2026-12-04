import { useCallback, useEffect, useState } from 'react'
import { FAVORITES_KEY, readStoredFavorites } from './cartModel'

/**
 * Danh sách món yêu thích ở máy (C-11). Tạm thời chỉ lưu trình duyệt vì chưa có
 * RPC yêu thích; khi có backend thì thay phần đọc/ghi trong hook này, chỗ dùng
 * giữ nguyên.
 */
export function useFavorites() {
  const [ids, setIds] = useState<number[]>(readStoredFavorites)

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids))
    } catch {
      // Trình duyệt chặn localStorage: vẫn giữ trong phiên.
    }
  }, [ids])

  const isFavorite = useCallback((id: number) => ids.includes(id), [ids])

  const toggleFavorite = useCallback((id: number) => {
    setIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }, [])

  return { ids, isFavorite, toggleFavorite }
}
