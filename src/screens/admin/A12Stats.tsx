import { useEffect, useMemo, useState } from 'react'
import { friendlyDataError } from '@/lib/errors'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { Link } from 'react-router-dom'
import { fetchRows } from '@/data/adminTables'
import type { RowRecord } from '@/data/adminTables'
import { TYPE_LABELS, STATUS_LABELS } from '@/data/orders'
import type { OrderType } from '@/data/orders'
import { formatVnd } from '@/lib/money'
import { RefreshCw } from 'lucide-react'

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10)
}

type Stats = {
  completedCount: number
  revenue: number
  cancelledCount: number
  requestCount: number
  totalCount: number
  byType: Record<string, number>
  topItems: { name: string; quantity: number }[]
  byHour: { hour: number; count: number }[]
  byDay: { day: string; count: number; revenue: number }[]
}

function computeStats(orders: RowRecord[], items: RowRecord[]): Stats {
  const completed = orders.filter((order) => order.status === 'completed')
  const revenue = completed.reduce((sum, order) => sum + Number(order.total ?? 0), 0)
  const byType: Record<string, number> = {}
  const byHourMap = new Map<number, number>()
  const byDayMap = new Map<string, { count: number; revenue: number }>()

  for (const order of orders) {
    const type = String(order.type)
    byType[type] = (byType[type] ?? 0) + 1
    const created = order.created_at ? new Date(String(order.created_at)) : null
    if (created && !Number.isNaN(created.getTime())) {
      const hour = Number(
        new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Ho_Chi_Minh',
          hour: '2-digit',
          hour12: false,
        }).format(created),
      )
      byHourMap.set(hour, (byHourMap.get(hour) ?? 0) + 1)
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(created)
      const entry = byDayMap.get(day) ?? { count: 0, revenue: 0 }
      entry.count += 1
      if (order.status === 'completed') entry.revenue += Number(order.total ?? 0)
      byDayMap.set(day, entry)
    }
  }

  const orderIds = new Set(orders.map((order) => order.id))
  const itemTotals = new Map<string, number>()
  for (const item of items) {
    if (!orderIds.has(item.order_id)) continue
    const name = String(item.product_name)
    itemTotals.set(name, (itemTotals.get(name) ?? 0) + Number(item.quantity ?? 0))
  }

  return {
    completedCount: completed.length,
    revenue,
    cancelledCount: orders.filter((order) => order.status === 'cancelled').length,
    requestCount: orders.filter((order) => order.status === 'request').length,
    totalCount: orders.length,
    byType,
    topItems: [...itemTotals.entries()]
      .map(([name, quantity]) => ({ name, quantity }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 10),
    byHour: [...byHourMap.entries()]
      .map(([hour, count]) => ({ hour, count }))
      .sort((a, b) => a.hour - b.hour),
    byDay: [...byDayMap.entries()]
      .map(([day, v]) => ({ day, count: v.count, revenue: v.revenue }))
      .sort((a, b) => b.day.localeCompare(a.day)),
  }
}

function exportCsv(orders: RowRecord[]) {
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
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `don-hang-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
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
              onClick={() => exportCsv(inRange)}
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
                <span className="admin-row__title">{stats.cancelledCount}</span>
              </div>
            </div>
            <div className="admin-row">
              <div className="admin-row__main">
                <span className="admin-row__meta">Đơn vào duyệt (request)</span>
                <span className="admin-row__title">{stats.requestCount}</span>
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
