import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Heart, Loader2, Plus, RotateCcw, UtensilsCrossed } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CustomerPage, CustomerPanel } from './CustomerScreenUI'
import { fetchFavorites, removeFavorite } from '@/data/customerActivity'
import type { FavoriteProduct } from '@/data/customerActivity'
import { getCurrentCustomer } from '@/data/customerAuth'
import { subscribeFavorites } from '@/features/favorites'
import { friendlyDataError } from '@/lib/errors'
import { notifyError, notifySuccess } from '@/lib/notify'
import { formatVnd } from '@/lib/money'

/**
 * C-11 — Món yêu thích (FR-20, BR-58).
 *
 * Không có dữ liệu mẫu: danh sách đọc từ `customer_favorites`. Khách chưa đăng
 * nhập hoặc chưa lưu món nào thì hiện hướng dẫn thay vì món giả.
 */
export function C11Favorites() {
  const [items, setItems] = useState<FavoriteProduct[]>([])
  const [state, setState] = useState<'loading' | 'guest' | 'error' | 'ready'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [removed, setRemoved] = useState<FavoriteProduct | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  const load = useCallback(async () => {
    setState('loading')
    setError(null)
    try {
      const customer = await getCurrentCustomer()
      if (!customer) {
        setState('guest')
        return
      }
      const rows = await fetchFavorites()
      setItems(rows)
      setState('ready')
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
      setState('error')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // Đồng bộ với C-02/C-17: thả tim ở màn khác thì danh sách này cập nhật theo.
  useEffect(() => {
    return subscribeFavorites(() => {
      void load()
    })
  }, [load])

  async function remove(item: FavoriteProduct) {
    setBusyId(item.id)
    try {
      await removeFavorite(item.id)
      setItems((rows) => rows.filter((row) => row.id !== item.id))
      setRemoved(item)
      notifySuccess('Đã bỏ yêu thích.')
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
    } finally {
      setBusyId(null)
    }
  }

  async function undo() {
    if (!removed) return
    const { addFavorite } = await import('@/data/customerActivity')
    try {
      await addFavorite(removed.id)
      setItems((rows) => [removed, ...rows])
      setRemoved(null)
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
    }
  }

  if (state === 'guest') {
    return (
      <CustomerPage title="Món bạn yêu thích" description="Lưu lại những món bạn muốn gọi lần sau.">
        <CustomerPanel title="Cần đăng nhập">
          <div className="customer-empty-state">
            <Heart aria-hidden="true" />
            <strong>Đăng nhập để lưu món yêu thích</strong>
            <p>Món bạn đã thích sẽ xuất hiện ở đây để lần sau gọi nhanh hơn.</p>
            <Link to="/login?returnTo=/favorites" className="button button--primary">
              Đăng nhập
            </Link>
          </div>
        </CustomerPanel>
      </CustomerPage>
    )
  }

  return (
    <CustomerPage title="Món bạn yêu thích" description="Lưu lại những món bạn muốn gọi lần sau.">
      {error ? <p className="customer-form-message" role="alert">{error}</p> : null}

      <CustomerPanel
        title={state === 'ready' && items.length > 0 ? `${items.length} món đã lưu` : 'Món yêu thích'}
        description="Chọn một món để xem chi tiết trong thực đơn."
      >
        {state === 'loading' ? (
          <div className="customer-empty-state">
            <Loader2 aria-hidden="true" className="spin" />
            <strong>Đang tải…</strong>
          </div>
        ) : state === 'error' ? (
          <div className="customer-empty-state">
            <strong>Chưa tải được danh sách</strong>
            <button type="button" className="button button--secondary" onClick={() => void load()}>
              Thử lại
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="customer-empty-state">
            <Heart aria-hidden="true" />
            <strong>Chưa có món yêu thích</strong>
            <p>Món bạn đã thích sẽ xuất hiện ở đây để lần sau gọi nhanh hơn.</p>
            <Link to="/menu" className="button button--primary">
              <Plus aria-hidden="true" /> Khám phá thực đơn
            </Link>
          </div>
        ) : (
          <>
            {removed ? (
              <div className="customer-undo-note" role="status">
                <span>Đã bỏ “{removed.name}” khỏi danh sách.</span>
                <button type="button" onClick={() => void undo()}>
                  <RotateCcw aria-hidden="true" /> Hoàn tác
                </button>
              </div>
            ) : null}
            <div className="customer-favorite-list">
              {items.map((item) => (
                <article className="customer-favorite-card" key={item.id}>
                  {item.imageUrl ? (
                    <Link
                      to={`/menu/${item.id}`}
                      className="customer-favorite-card__visual customer-favorite-card__visual--image"
                    >
                      <img src={item.imageUrl} alt={item.name} loading="lazy" />
                    </Link>
                  ) : (
                    <div className="customer-favorite-card__visual" aria-hidden="true">
                      <UtensilsCrossed />
                    </div>
                  )}
                  <div className="customer-favorite-card__content">
                    {item.categoryName ? (
                      <span className="customer-category-label">{item.categoryName}</span>
                    ) : null}
                    <h3>{item.name}</h3>
                    <p>
                      {formatVnd(item.basePrice)} / {item.unit}
                      {!item.isAvailable ? ' · Tạm hết' : ''}
                    </p>
                  </div>
                  <div className="customer-favorite-card__actions">
                    <button
                      type="button"
                      className="customer-icon-action is-favorite"
                      aria-label={`Bỏ yêu thích ${item.name}`}
                      disabled={busyId === item.id}
                      onClick={() => void remove(item)}
                    >
                      <Heart aria-hidden="true" fill="currentColor" />
                    </button>
                    <Link to={`/menu/${item.id}`} className="button button--secondary">
                      <span>Xem món</span>
                      <ArrowRight aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </CustomerPanel>
    </CustomerPage>
  )
}
