import { useEffect, useState } from 'react'
import { Bell, Clock3, Store } from 'lucide-react'
import { ScreenState } from '@/components/ScreenState'
import { fetchPublicSettings, type PublicSettings } from '@/data/publicSettings'
import { Button } from '@/components/ui/button'

export function C16ShopStatus() {
  const [settings, setSettings] = useState<PublicSettings | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetchPublicSettings()
      .then((result) => {
        if (!cancelled) {
          setSettings(result)
          setError(null)
          setLoading(false)
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'Không tải được trạng thái quán.')
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  if (loading) return <ScreenState state="loading" loadingLabel="Đang kiểm tra trạng thái quán…" />
  if (error || !settings) {
    return (
      <ScreenState
        state="error"
        errorMessage={error ?? 'Không tải được trạng thái quán.'}
        onRetry={() => {
          setLoading(true)
          setReloadKey((key) => key + 1)
        }}
      />
    )
  }

  const pausedUntil = settings.pausedUntil ? new Date(settings.pausedUntil) : null
  const validPausedUntil = pausedUntil && Number.isFinite(pausedUntil.getTime()) ? pausedUntil : null
  const isPaused = !settings.acceptingOrders

  return (
    <section className="shop-status-page" aria-labelledby="shop-status-title">
      <header className="shop-status-page__header">
        <span className={`shop-status-page__icon${isPaused ? ' is-paused' : ''}`} aria-hidden="true">
          <Store />
        </span>
        <p className="shop-status-page__eyebrow">Như Ngọc Hồ</p>
        <h1 id="shop-status-title">{isPaused ? 'Quán đang tạm ngưng nhận đơn' : 'Quán đang nhận đơn'}</h1>
        <p className="shop-status-page__summary">
          {isPaused
            ? 'Bạn vẫn có thể xem thực đơn. Quán sẽ nhận đơn trở lại khi mở bán.'
            : 'Bạn có thể chọn món và gửi đơn cho quán ngay bây giờ.'}
        </p>
      </header>

      <section className="shop-status-page__details" aria-label="Thông tin trạng thái quán">
        <div className="shop-status-page__detail">
          <span className="shop-status-page__detail-icon" aria-hidden="true"><Clock3 /></span>
          <div>
            <h2>{validPausedUntil ? 'Dự kiến mở lại' : 'Thời gian chuẩn bị tham khảo'}</h2>
            <p>
              {isPaused && validPausedUntil
                ? new Intl.DateTimeFormat('vi-VN', {
                    weekday: 'long',
                    hour: '2-digit',
                    minute: '2-digit',
                  }).format(validPausedUntil)
                : `${settings.waitDefaultMin} phút sau khi quán xác nhận đơn`}
            </p>
          </div>
        </div>
        <div className="shop-status-page__notice" role="note">
          Thời gian thực tế có thể thay đổi theo lượng đơn và sẽ được quán xác nhận.
        </div>
      </section>

      <section className="shop-status-page__notify" aria-labelledby="shop-status-notify-title">
        <span className="shop-status-page__detail-icon" aria-hidden="true"><Bell /></span>
        <div>
          <h2 id="shop-status-notify-title">Báo tôi khi quán mở lại</h2>
          <p>Thông báo mở lại chưa được kết nối với hệ thống gửi thông báo.</p>
        </div>
        <Button type="button" variant="outline" disabled aria-describedby="shop-status-notify-title">
          Chưa khả dụng
        </Button>
      </section>
    </section>
  )
}
