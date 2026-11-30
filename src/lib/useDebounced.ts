import { useEffect, useState } from 'react'

/**
 * Trả về giá trị đã debounce sau `delay` ms.
 * Mọi truy vấn/lọc gắn với ô nhập đều phải đi qua hàm này.
 */
export function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timer)
  }, [value, delay])
  return debounced
}
