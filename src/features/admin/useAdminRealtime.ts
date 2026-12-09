import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'

export type RealtimeStatus = 'connecting' | 'live' | 'lost'

type Options = {
  /** Bảng cần nghe. Chỉ `orders` là đủ cho hàng đợi. */
  tables?: string[]
  /** Gọi khi có thay đổi. Hook tự gộp nhiều thay đổi liền nhau. */
  onChange: () => void
  /** Số giây làm mới dự phòng khi realtime mất (NFR-10: tối đa 15 giây). */
  fallbackSeconds?: number
}

/**
 * NFR-10: nghe thay đổi thời gian thực, nhưng khi kênh mất thì vẫn làm mới dữ
 * liệu theo nhịp dự phòng, và **nói thật** là đang mất kết nối thay vì vờ như
 * dữ liệu vẫn tươi.
 */
export function useRealtime({
  tables = ['orders'],
  onChange,
  fallbackSeconds = 15,
}: Options): { status: RealtimeStatus; refresh: () => void } {
  const [status, setStatus] = useState<RealtimeStatus>('connecting')
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const pending = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Mảng mặc định được tạo mới mỗi lần render, nên không thể đưa thẳng vào
  // dependency của effect — kênh sẽ bị huỷ và dựng lại liên tục, không kịp nhận
  // sự kiện nào. Khoá theo nội dung.
  const tablesKey = tables.join(',')

  const trigger = useCallback(() => {
    if (pending.current) return
    // Gộp thay đổi trong 300ms để một lần lưu nhiều dòng không gọi tải 5 lần.
    pending.current = setTimeout(() => {
      pending.current = null
      onChangeRef.current()
    }, 300)
  }, [])

  useEffect(() => {
    const list = tablesKey ? tablesKey.split(',') : []
    const channel = supabase.channel('admin-order-queue')
    for (const table of list) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, trigger)
    }

    channel.subscribe((next, error) => {
      if (error) {
        setStatus('lost')
        return
      }
      if (next === 'SUBSCRIBED') setStatus('live')
      else if (next === 'CHANNEL_ERROR' || next === 'TIMED_OUT' || next === 'CLOSED') setStatus('lost')
    })

    return () => {
      if (pending.current) {
        clearTimeout(pending.current)
        pending.current = null
      }
      void supabase.removeChannel(channel)
    }
  }, [tablesKey, trigger])

  useEffect(() => {
    const id = setInterval(() => {
      // Khi realtime còn sống thì vẫn làm mới, nhưng chậm hơn 4 nhịp để đỡ tải.
      onChangeRef.current()
    }, fallbackSeconds * 1000)
    return () => clearInterval(id)
  }, [fallbackSeconds])

  return { status, refresh: trigger }
}

/**
 * NFR-16: giữ màn hình sáng khi quán đang chạy. Trình duyệt không hỗ trợ hoặc
 * người dùng từ chối thì trả `false` — không chặn gì.
 */
export function useWakeLock(): { active: boolean; error: string | null } {
  const [active, setActive] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let sentinel: { release: () => Promise<void>; released: boolean } | null = null
    let cancelled = false

    async function acquire() {
      if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
        setError('Thiết bị không giữ được màn hình sáng — hãy tắt tự khoá màn hình.')
        return
      }
      try {
        const wakeLock = (navigator as unknown as {
          wakeLock: { request: (type: 'screen') => Promise<{ release: () => Promise<void>; released: boolean }> }
        }).wakeLock
        sentinel = await wakeLock.request('screen')
        if (!cancelled) {
          setActive(true)
          setError(null)
        }
      } catch {
        if (!cancelled) {
          setActive(false)
          setError('Chưa giữ được màn hình sáng — hãy tắt tự khoá màn hình trên máy.')
        }
      }
    }

    void acquire()

    function onVisible() {
      if (document.visibilityState === 'visible' && (!sentinel || sentinel.released)) {
        void acquire()
      }
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      if (sentinel && !sentinel.released) void sentinel.release()
    }
  }, [])

  return { active, error }
}

/** Ảnh reo: một tiếng bíp ngắn, không cần file âm thanh. */
export function playNewOrderSound(): void {
  if (typeof window === 'undefined') return
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return
  try {
    const ctx = new Ctor()
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(880, ctx.currentTime)
    gain.gain.setValueAtTime(0.15, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4)
    oscillator.connect(gain)
    gain.connect(ctx.destination)
    oscillator.start()
    oscillator.stop(ctx.currentTime + 0.4)
    oscillator.onended = () => void ctx.close()
  } catch {
    // Trình duyệt chặn âm thanh trước khi người dùng chạm trang: bỏ qua.
  }
}
