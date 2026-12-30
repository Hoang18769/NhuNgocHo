import { useEffect, useRef, useState } from 'react'
import { fetchBillTemplate } from '@/data/settings'
import { DEFAULT_BILL_TEMPLATE, type BillTemplate } from '@/lib/billTemplate'

/**
 * Tải mẫu hoá đơn một lần khi màn mount và giữ trong ref để lúc bấm in đọc
 * được ngay (không fetch trong click — Web Share cần user gesture).
 */
export function useBillTemplate() {
  const templateRef = useRef<BillTemplate>(DEFAULT_BILL_TEMPLATE)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchBillTemplate()
      .then((template) => {
        if (cancelled) return
        templateRef.current = template
        setLoaded(true)
      })
      .catch(() => {
        // Lỗi mạng: vẫn in được bằng mẫu mặc định.
        if (!cancelled) setLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return { templateRef, loaded }
}
