import { useEffect, useMemo, useState } from 'react'
import { friendlyDataError } from '@/lib/errors'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { Link } from 'react-router-dom'
import { fetchRows } from '@/data/adminTables'
import type { RowRecord } from '@/data/adminTables'
import { todayInShopTimeZone } from '@/data/shopState'
import { TYPE_LABELS, STATUS_LABELS } from '@/data/orders'
import type { OrderType } from '@/data/orders'
import { computeStats } from '@/data/stats'
import { saveBlob } from '@/lib/adminApp'
import { notifySuccess } from '@/lib/notify'
import { formatVnd } from '@/lib/money'
import { RefreshCw } from 'lucide-react'

// Ngày mặc định theo giờ quán (Asia/Ho_Chi_Minh), không theo UTC: lúc 00:00–07:00
// giờ Việt Nam, ngày UTC vẫn là hôm qua nên đơn vừa bấm bị loại khỏi khoảng mặc định.
function todayIso(): string {
  return todayInShopTimeZone()
}

function daysAgoIso(days: number): string {
  return todayInShopTimeZone(new Date(Date.now() - days * 86400000))
}

function formatRate(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0%'
  return `${Math.round(value * 100)}%`
}

async function exportCsv(orders: RowRecord[]) {
  const header = ['Mã đơn', 'Khách', 'SĐT', 'Loại', 'Trạng thái', 'Tổng tiền', 'Thời gian tạo']
  const rows = orders.map((o) => [
    String(o.code ?? ''),
    String(o.contact_name ?? ''),
    String(o.contact_phone ?? ''),
    String(o.type ?? ''),
    String(o.status ?? ''),
    String(o.total ?? 0),
    o.created_at ? new Date(String(o.created_at)).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '',
  ])
  const csv = [header, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n')
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
  const fileName = `don-hang-${new Date().toISOString().slice(0, 10)}.csv`
  const outcome = await saveBlob(blob, fileName)
  if (outcome === 'native') notifySuccess(`Đã lưu ${fileName} vào thư mục Download/NhuNgocHo.`)
}
export function A12Stats() {
  const [from, setFrom] = useState(daysAgoIso(30))
  const [to, setTo] = useState(todayIso())
  const [typeFilter, setTypeFilter] = useState<OrderType | 'all'>('all')
  const [search, setSearch] = useState('')
  const [state, setState] = useState<'loading' | 'error' | 'success'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [orders, setOrders] = useState<RowRecord[]>([])
  const [items, setItems] = useState<RowRecord[]>([])
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchRows('orders'), fetchRows('order_items')])
      .then(([orderRows, itemRows]) => {
        if (cancelled) return
        setOrders(orderRows)
        setItems(itemRows)
        setState('success')
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setState('error')
        setError(friendlyDataError(err))
      })
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  const inRange = useMemo(() => {
    const start = new Date(`${from}T00:00:00+07:00`).getTime()
    const end = new Date(`${to}T23:59:59+07:00`).getTime()
    const needle = search.trim().toLowerCase()
    return orders.filter((order) => {
      const created = order.created_at ? new Date(String(order.created_at)).getTime() : NaN
      if (!Number.isFinite(created) || created < start || created > end) return false
      if (typeFilter !== 'all' && String(order.type) !== typeFilter) return false
      if (needle) {
        const hay = `${order.code ?? ''} ${order.contact_name ?? ''} ${order.contact_phone ?? ''}`.toLowerCase()
        if (!hay.includes(needle)) return false
      }
      return true
    })
  }, [orders, from, to, typeFilter, search])

  const stats = useMemo(() => computeStats(inRange, items), [inRange, items])

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader
        actions={
          <>
            <button
              type="button"
              className="button button--secondary"
              onClick={() => void exportCsv(inRange)}
              disabled={inRange.length === 0}
            >
              Xuất CSV
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label="Tải lại"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              <RefreshCw aria-hidden="true" />
            </button>
          </>
        }
      >
        <div className="admin-stats-filters">
          <label className="admin-field__label" htmlFor="from">Từ</label>
          <input
            id="from"
            type="date"
            className="admin-input"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
          <label className="admin-field__label" htmlFor="to">Đến</label>
          <input
            id="to"
            type="date"
            className="admin-input"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
          <select
            className="admin-select"
            aria-label="Lọc loại đơn"
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value as OrderType | 'all')}
          >
            <option value="all">Tất cả loại</option>
            {Object.keys(TYPE_LABELS).map((key) => (
              <option key={key} value={key}>
                {TYPE_LABELS[key as OrderType]}
              </option>
            ))}
          </select>
          <input
            className="admin-input"
            type="search"
            placeholder="Tìm mã đơn, tên, SĐT"
            aria-label="Tìm đơn"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </AdminPageHeader>

      <div className="admin-panel">
        <ScreenState
          state={state}
          errorMessage={error ?? 'Không tải được số liệu.'}
          onRetry={() => setReloadKey((key) => key + 1)}
        >
          <div className="admin-form-grid">
            <div className="admin-row">
              <div className="admin-row__main">
                <span className="admin-row__meta">Tổng đơn trong khoảng</span>
                <span className="admin-row__title">{stats.totalCount}</span>
              </div>
            </div>
            <div className="admin-row">
              <div className="admin-row__main">
                <span className="admin-row__meta">Doanh thu (đơn hoàn tất)</span>
                <span className="admin-row__title">{formatVnd(stats.revenue)}</span>
              </div>
            </div>
            <div className="admin-row">
              <div className="admin-row__main">
                <span className="admin-row__meta">Đơn hoàn tất</span>
                <span className="admin-row__title">{stats.completedCount}</span>
              </div>
            </div>
            <div className="admin-row">
              <div className="admin-row__main">
                <span className="admin-row__meta">Đơn huỷ</span>
                <span className="admin-row__title">
                  {stats.cancelledCount} · {formatRate(stats.cancelRate)}
                </span>
              </div>
            </div>
            <div className="admin-row">
              <div className="admin-row__main">
                <span className="admin-row__meta">Đơn vào duyệt (request)</span>
                <span className="admin-row__title">
                  {stats.requestCount} · {formatRate(stats.requestRate)}
                </span>
              </div>
            </div>
          </div>

          <p className="admin-subheading">Số đơn theo loại</p>
          {Object.keys(stats.byType).length === 0 ? (
            <p className="admin-field__hint">Chưa có đơn trong khoảng này.</p>
          ) : (
            <div className="admin-toolbar">
              {Object.entries(stats.byType).map(([type, count]) => (
                <span className="admin-badge admin-badge--readonly" key={type}>
                  {TYPE_LABELS[type as OrderType] ?? type}: {count}
                </span>
              ))}
            </div>
          )}

          <p className="admin-subheading">Món bán chạy</p>
          {stats.topItems.length === 0 ? (
            <p className="admin-field__hint">Chưa có dữ liệu món.</p>
          ) : (
            <div className="admin-list">
              {stats.topItems.map((item) => (
                <div className="admin-row" key={item.name}>
                  <div className="admin-row__main">
                    <span className="admin-row__title">{item.name}</span>
                  </div>
                  <span className="admin-field__hint">{item.quantity} phần</span>
                </div>
              ))}
            </div>
          )}

          <p className="admin-subheading">Khách quen</p>
          {stats.topCustomers.length === 0 ? (
            <p className="admin-field__hint">Chưa có đơn hoàn tất trong khoảng này.</p>
          ) : (
            <div className="admin-list">
              {stats.topCustomers.map((customer, index) => (
                <div className="admin-row" key={`${customer.phone}-${customer.name}-${index}`}>
                  <div className="admin-row__main">
                    <span className="admin-row__title">{customer.name}</span>
                    <span className="admin-row__meta">{customer.phone || 'Không có SĐT'}</span>
                  </div>
                  <div className="admin-row__aside">
                    <strong>{customer.orders} đơn</strong>
                    <span className="admin-field__hint">{formatVnd(customer.spent)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <p className="admin-subheading">Theo ngày</p>
          {stats.byDay.length === 0 ? (
            <p className="admin-field__hint">Chưa có dữ liệu.</p>
          ) : (
            <div className="admin-list">
              {stats.byDay.map((row) => (
                <div className="admin-row" key={row.day}>
                  <div className="admin-row__main">
                    <span className="admin-row__title">{row.day}</span>
                    <span className="admin-row__meta">{row.count} đơn</span>
                  </div>
                  <span className="admin-field__hint">{formatVnd(row.revenue)}</span>
                </div>
              ))}
            </div>
          )}

          <p className="admin-subheading">Số đơn theo giờ</p>
          {stats.byHour.length === 0 ? (
            <p className="admin-field__hint">Chưa có dữ liệu.</p>
          ) : (
            <div className="admin-toolbar">
              {stats.byHour.map((slot) => (
                <span className="admin-badge admin-badge--readonly" key={slot.hour}>
                  {String(slot.hour).padStart(2, '0')}h: {slot.count}
                </span>
              ))}
            </div>
          )}

          <p className="admin-subheading">Danh sách đơn ({inRange.length})</p>
          {inRange.length === 0 ? (
            <p className="admin-field__hint">Chưa có đơn trong khoảng này.</p>
          ) : (
            <div className="admin-list">
              {inRange.slice(0, 200).map((order) => (
                <Link
                  key={String(order.id)}
                  to={`/admin/orders/${order.id}`}
                  className="admin-row admin-row--link"
                >
                  <div className="admin-row__main">
                    <span className="admin-row__title">#{String(order.code)}</span>
                    <span className="admin-row__meta">
                      {String(order.contact_name ?? 'Khách')} · {TYPE_LABELS[order.type as OrderType] ?? String(order.type)} · {STATUS_LABELS[order.status as keyof typeof STATUS_LABELS] ?? String(order.status)}
                    </span>
                  </div>
                  <div className="admin-row__aside">
                    <strong>{formatVnd(Number(order.total ?? 0))}</strong>
                    <span className="admin-field__hint">
                      {order.created_at ? new Date(String(order.created_at)).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—'}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </ScreenState>
      </div>
    </section>
  )
}
