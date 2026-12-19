import type { RowRecord } from '@/data/adminTables'

/**
 * FR-43: tính số liệu thống kê từ đơn và dòng món đã tải.
 *
 * Tách khỏi màn A-12 để test được mà không cần trình duyệt. Mọi phép tính theo
 * giờ Việt Nam; đơn tính doanh thu chỉ là đơn `completed`.
 */
export type Stats = {
  completedCount: number
  revenue: number
  cancelledCount: number
  requestCount: number
  totalCount: number
  /** Tỉ lệ trên tổng đơn trong khoảng, 0 … 1. */
  cancelRate: number
  requestRate: number
  byType: Record<string, number>
  topItems: { name: string; quantity: number }[]
  byHour: { hour: number; count: number }[]
  byDay: { day: string; count: number; revenue: number }[]
  topCustomers: { name: string; phone: string; orders: number; spent: number }[]
}

const TIME_ZONE = 'Asia/Ho_Chi_Minh'

function rate(part: number, total: number): number {
  return total > 0 ? part / total : 0
}

export function computeStats(orders: RowRecord[], items: RowRecord[]): Stats {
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
          timeZone: TIME_ZONE,
          hour: '2-digit',
          hour12: false,
        }).format(created),
      )
      byHourMap.set(hour, (byHourMap.get(hour) ?? 0) + 1)
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(created)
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

  // Khách quen: gộp theo tài khoản khách, khách vãng lai gộp theo SĐT.
  const customerMap = new Map<string, { name: string; phone: string; orders: number; spent: number }>()
  for (const order of completed) {
    const phone = String(order.contact_phone ?? '')
    const key = order.customer_id != null ? `id:${order.customer_id}` : `phone:${phone}`
    if (!phone && order.customer_id == null) continue
    const entry = customerMap.get(key) ?? {
      name: String(order.contact_name ?? 'Khách'),
      phone,
      orders: 0,
      spent: 0,
    }
    entry.orders += 1
    entry.spent += Number(order.total ?? 0)
    customerMap.set(key, entry)
  }

  const cancelledCount = orders.filter((order) => order.status === 'cancelled').length
  const requestCount = orders.filter((order) => order.status === 'request').length
  const totalCount = orders.length

  return {
    completedCount: completed.length,
    revenue,
    cancelledCount,
    requestCount,
    totalCount,
    cancelRate: rate(cancelledCount, totalCount),
    requestRate: rate(requestCount, totalCount),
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
    topCustomers: [...customerMap.values()]
      .sort((a, b) => b.orders - a.orders || b.spent - a.spent)
      .slice(0, 5),
  }
}
