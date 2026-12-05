import { useCallback, useEffect, useState } from 'react'
import { friendlyDataError } from '@/lib/errors'
import { Link } from 'react-router-dom'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import {
  REQUEST_REASON_LABELS,
  STATUS_LABELS,
  TYPE_LABELS,
  adminAddEta,
  adminApproveRequest,
  adminCancelOrder,
  adminCompleteOrder,
  adminMarkReady,
  fetchOrderQueue,
  fetchRecentOrders,
} from '@/data/orders'
import type { OrderWithItems } from '@/data/orders'
import { formatCountdown, formatTime } from '@/lib/datetime'
import { formatVnd } from '@/lib/money'

type Tab = 'new' | 'request' | 'recent'

const TAB_LABELS: Record<Tab, string> = {
  new: 'Mới',
  request: 'Yêu cầu',
  recent: 'Gần đây',
}

/** A-02 — Dashboard, hàng đợi đơn (/admin). */
export function A02Dashboard() {
  const [tab, setTab] = useState<Tab>('new')
  const [state, setState] = useState<'loading' | 'error' | 'empty' | 'success'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [orders, setOrders] = useState<OrderWithItems[]>([])
  const [reloadKey, setReloadKey] = useState(0)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const data = tab === 'recent' ? await fetchRecentOrders() : await fetchOrderQueue([tab])
        if (cancelled) return
        setOrders(data)
        setState(data.length === 0 ? 'empty' : 'success')
      } catch (err) {
        if (cancelled) return
        setState('error')
        setError(friendlyDataError(err))
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [tab, reloadKey])

  const run = useCallback(async (orderId: number, action: () => Promise<void>) => {
    setActionError(null)
    setBusyId(orderId)
    try {
      await action()
      setReloadKey((key) => key + 1)
    } catch (err) {
      setActionError(friendlyDataError(err))
    } finally {
      setBusyId(null)
    }
  }, [])

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader
        actions={
          <button
            type="button"
            className="button button--secondary"
            onClick={() => setReloadKey((key) => key + 1)}
          >
            Tải lại
          </button>
        }
      >
        <div className="admin-tabs" role="tablist">
          {(['new', 'request', 'recent'] as Tab[]).map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              className={tab === value ? 'admin-tab active' : 'admin-tab'}
              onClick={() => setTab(value)}
            >
              {TAB_LABELS[value]}
            </button>
          ))}
        </div>
      </AdminPageHeader>

        {actionError ? <p className="admin-error">{actionError}</p> : null}

        <ScreenState
          state={state}
          errorMessage={error ?? 'Không tải được đơn.'}
          onRetry={() => setReloadKey((key) => key + 1)}
          emptyTitle={
            tab === 'request'
              ? 'Không có yêu cầu chờ duyệt'
              : tab === 'new'
                ? 'Không có đơn mới'
                : 'Chưa có đơn gần đây'
          }
          emptyDescription="Đơn mới sẽ tự hiện khi khách đặt."
        >
          <div className="admin-list">
            {orders.map((order) => {
              const busy = busyId === order.id
              return (
                <div className="admin-panel" key={order.id}>
                  <div className="admin-toolbar">
                    <Link className="admin-row__title" to={`/admin/orders/${order.id}`}>
                      #{order.code}
                    </Link>
                    <span className="admin-badge admin-badge--readonly">
                      {STATUS_LABELS[order.status]}
                    </span>
                    <span className="admin-field__hint">{TYPE_LABELS[order.type]}</span>
                    <span className="admin-toolbar__spacer" />
                    <span className="admin-field__hint">
                      {formatTime(order.scheduled_for ?? order.estimated_ready_at)}
                    </span>
                  </div>

                  <div className="admin-row__meta">
                    {order.contact_name ?? 'Khách'} {order.contact_phone ?? ''}
                    {order.request_reasons.length > 0
                      ? ` · ${order.request_reasons
                          .map((reason) => REQUEST_REASON_LABELS[reason] ?? reason)
                          .join(', ')}`
                      : ''}
                  </div>

                  <ul className="admin-field__hint" style={{ margin: 0, paddingLeft: '18px' }}>
                    {order.items.map((item) => (
                      <li key={item.id}>
                        {item.quantity} × {item.product_name}
                        {item.note ? ` — ${item.note}` : ''}
                      </li>
                    ))}
                  </ul>

                  <div className="admin-toolbar">
                    <strong>{formatVnd(order.total)}</strong>
                    <span className="admin-field__hint">
                      {order.payment_method === 'momo' ? 'MoMo' : 'Tiền mặt'}
                    </span>
                    {order.status === 'request' ? (
                      <span className="admin-field__hint">
                        {formatCountdown(order.request_expires_at)}
                      </span>
                    ) : null}
                  </div>

                  <div className="admin-actions">
                    {order.status === 'request' ? (
                      <>
                        <button
                          type="button"
                          className="button button--primary"
                          disabled={busy}
                          onClick={() => void run(order.id, () => adminApproveRequest(order.id))}
                        >
                          Chấp nhận
                        </button>
                        <Link className="button button--secondary" to={`/admin/orders/${order.id}`}>
                          Báo phí / Từ chối
                        </Link>
                      </>
                    ) : null}

                    {order.status === 'new' ? (
                      <>
                        <button
                          type="button"
                          className="button button--secondary"
                          disabled={busy}
                          onClick={() => void run(order.id, () => adminAddEta(order.id, 30))}
                        >
                          +30 phút
                        </button>
                        <button
                          type="button"
                          className="button button--secondary"
                          disabled={busy}
                          onClick={() => void run(order.id, () => adminMarkReady(order.id))}
                        >
                          Xong món
                        </button>
                        <button
                          type="button"
                          className="button button--primary"
                          disabled={busy}
                          onClick={() => void run(order.id, () => adminCompleteOrder(order.id, true))}
                        >
                          Hoàn tất &amp; đã thu
                        </button>
                        <button
                          type="button"
                          className="button button--ghost"
                          disabled={busy}
                          onClick={() => {
                            const reason = window.prompt('Lý do huỷ đơn:')
                            if (reason?.trim()) {
                              void run(order.id, () => adminCancelOrder(order.id, reason.trim()))
                            }
                          }}
                        >
                          Huỷ
                        </button>
                      </>
                    ) : null}

                    <Link className="button button--ghost" to={`/admin/orders/${order.id}`}>
                      Chi tiết
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>
        </ScreenState>
    </section>
  )
}
