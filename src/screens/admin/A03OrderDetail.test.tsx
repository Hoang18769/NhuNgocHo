import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { A03OrderDetail } from './A03OrderDetail'
import type { OrderDetail, OrderEvent } from '@/data/orders'

const fetchOrder = vi.fn()
const fetchOrderEvents = vi.fn()
const printOrderBill = vi.fn()

vi.mock('@/data/orders', async () => {
  const actual = await vi.importActual<typeof import('@/data/orders')>('@/data/orders')
  return {
    ...actual,
    fetchOrder: (...args: unknown[]) => fetchOrder(...args),
    fetchOrderEvents: (...args: unknown[]) => fetchOrderEvents(...args),
  }
})

vi.mock('@/data/settings', () => ({
  fetchBillTemplate: () =>
    Promise.resolve({
      shopName: 'Như Ngọc Hồ',
      shopAddress: '',
      shopPhone: '',
      footer: 'Cảm ơn quý khách!',
      size: 'medium',
      sections: ['header', 'order', 'customer', 'items', 'totals', 'payment', 'note', 'footer'],
    }),
}))

vi.mock('@/features/admin/billShare', () => ({
  printOrderBill: (...args: unknown[]) => printOrderBill(...args),
}))

vi.mock('@/lib/notify', () => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function makeOrder(overrides: Partial<OrderDetail> = {}): OrderDetail {
  return {
    id: 42,
    public_id: '00000000-0000-0000-0000-000000000042',
    code: '1220-001',
    customer_id: 1,
    type: 'delivery',
    status: 'new',
    request_reasons: [],
    needs_attention: false,
    attention_reason: null,
    contact_name: 'Lan',
    contact_phone: '0900000001',
    created_at: '2026-12-20T03:00:00Z',
    scheduled_for: null,
    estimated_ready_at: '2026-12-20T03:30:00Z',
    ready_at: null,
    payment_method: 'cash',
    payment_status: 'unpaid',
    payment_claimed_at: null,
    payment_confirmed_at: null,
    delivery_recipient_name: 'Lan',
    delivery_recipient_phone: '0900000001',
    delivery_address: '12 Nguyễn Trãi',
    delivery_lat: 10.793537,
    delivery_lng: 106.7009,
    distance_km: 1.85,
    address_id: 3,
    address_locate_note: 'Đối diện quán cà phê',
    adjustments: [],
    items: [],
    subtotal: 60000,
    delivery_fee: 0,
    adjustment_amount: 0,
    total: 60000,
    note: null,
    internal_note: null,
    adjustment_note: null,
    cancel_requested_at: null,
    cancel_request_late: false,
    cancel_request_reason: null,
    printed_at: null,
    ...overrides,
  } as unknown as OrderDetail
}

const EVENTS: OrderEvent[] = []

function renderScreen() {
  return render(
    <MemoryRouter initialEntries={['/admin/orders/42']}>
      <Routes>
        <Route path="/admin/orders/:id" element={<A03OrderDetail />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('A03OrderDetail — ghi chú tìm địa chỉ (FR-07)', () => {
  it('hiện ghi chú tìm địa chỉ của đơn giao', async () => {
    fetchOrder.mockResolvedValue(makeOrder())
    fetchOrderEvents.mockResolvedValue(EVENTS)

    renderScreen()

    expect(await screen.findByText(/12 Nguyễn Trãi/)).toBeTruthy()
    expect(screen.getByText(/Ghi chú tìm địa chỉ: Đối diện quán cà phê/)).toBeTruthy()
    expect(fetchOrder).toHaveBeenCalledWith(42)
  })

  it('không hiện dòng ghi chú khi địa chỉ không có locate_note', async () => {
    fetchOrder.mockResolvedValue(makeOrder({ address_locate_note: null }))
    fetchOrderEvents.mockResolvedValue(EVENTS)

    renderScreen()

    expect(await screen.findByText(/12 Nguyễn Trãi/)).toBeTruthy()
    expect(screen.queryByText(/Ghi chú tìm địa chỉ:/)).toBeNull()
  })
})

describe('A03OrderDetail — duyệt request sau khi khách đồng ý đề xuất (A-04, BR-21)', () => {
  it('khoá Chấp nhận và báo đang chờ khách khi đề xuất còn chờ phản hồi', async () => {
    fetchOrder.mockResolvedValue(
      makeOrder({
        status: 'request',
        awaiting_customer: true,
        delivery_fee: 10000,
        total: 90000,
        subtotal: 80000,
      }),
    )
    fetchOrderEvents.mockResolvedValue(EVENTS)

    renderScreen()

    expect(await screen.findByText(/Đang chờ khách phản hồi đề xuất \(phí 10\.000đ\)/)).toBeTruthy()
    const accept = screen.getByRole('button', { name: 'Chấp nhận' }) as HTMLButtonElement
    expect(accept.disabled).toBe(true)
  })

  it('hiện thẻ khách đã đồng ý phí và mở khoá Chấp nhận', async () => {
    fetchOrder.mockResolvedValue(
      makeOrder({
        status: 'request',
        awaiting_customer: false,
        customer_confirmed_at: '2026-12-20T03:05:00Z',
        delivery_fee: 10000,
        total: 90000,
        subtotal: 80000,
      }),
    )
    fetchOrderEvents.mockResolvedValue(EVENTS)

    renderScreen()

    expect(
      await screen.findByText('Khách đã đồng ý phí 10.000đ, chờ bạn Chấp nhận.'),
    ).toBeTruthy()
    const accept = screen.getByRole('button', { name: 'Chấp nhận' }) as HTMLButtonElement
    expect(accept.disabled).toBe(false)
  })
})

describe('A03OrderDetail — hình thức thanh toán (BR-36, D-59)', () => {
  it('hiện “Chuyển khoản” khi đơn dùng hình thức transfer', async () => {
    fetchOrder.mockResolvedValue(makeOrder({ payment_method: 'transfer' }))
    fetchOrderEvents.mockResolvedValue(EVENTS)

    renderScreen()

    expect(await screen.findByText(/Chuyển khoản/)).toBeTruthy()
  })
})

describe('A03OrderDetail — nhiều dòng phụ thu/giảm giá (FR-50, D-57)', () => {
  const adjustments = [
    {
      id: 1,
      order_id: 42,
      label: 'giảm giá',
      amount: -5000,
      sort_order: 1,
      created_at: '2026-12-27T03:00:00Z',
    },
    {
      id: 2,
      order_id: 42,
      label: 'thêm trà',
      amount: 5000,
      sort_order: 2,
      created_at: '2026-12-27T03:00:00Z',
    },
  ]

  it('hiện từng dòng phụ thu/giảm giá của đơn bấm nhanh', async () => {
    fetchOrder.mockResolvedValue(
      makeOrder({
        subtotal: 45000,
        adjustment_amount: 0,
        adjustment_note: 'giảm giá, thêm trà',
        total: 45000,
        adjustments,
      }),
    )
    fetchOrderEvents.mockResolvedValue(EVENTS)

    renderScreen()

    expect(await screen.findByText('giảm giá: −5.000đ')).toBeTruthy()
    expect(screen.getByText('thêm trà: +5.000đ')).toBeTruthy()
    expect(screen.getByText('Tổng 45.000đ')).toBeTruthy()
  })

  it('đơn cũ không có dòng order_adjustments thì hiện khoản điều chỉnh gộp', async () => {
    fetchOrder.mockResolvedValue(
      makeOrder({
        subtotal: 60000,
        adjustment_amount: -5000,
        adjustment_note: 'giảm giá',
        total: 55000,
        adjustments: [],
      }),
    )
    fetchOrderEvents.mockResolvedValue(EVENTS)

    renderScreen()

    expect(await screen.findByText('Điều chỉnh -5.000đ (giảm giá)')).toBeTruthy()
    expect(screen.getByText('Tổng 55.000đ')).toBeTruthy()
  })

  it('in hoá đơn: gọi chia sẻ ảnh và hiện badge Đã in sau khi đánh dấu', async () => {
    printOrderBill.mockResolvedValue({ outcome: 'shared', printedAt: '2026-12-30T02:00:00Z' })
    fetchOrder.mockResolvedValue(makeOrder())
    fetchOrderEvents.mockResolvedValue(EVENTS)

    renderScreen()
    const button = await screen.findByRole('button', { name: 'In bill' })
    expect(screen.queryByText('Đã in')).toBeNull()
    fireEvent.click(button)

    await waitFor(() => expect(printOrderBill).toHaveBeenCalledTimes(1))
    expect(printOrderBill.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({ id: 42, code: '1220-001' }),
    )
    expect(await screen.findByText('Đã in')).toBeTruthy()
  })

  it('đơn đã in sẵn thì hiện badge Đã in, vẫn bấm in lại được', async () => {
    printOrderBill.mockResolvedValue({ outcome: 'shared', printedAt: '2026-12-29T02:00:00Z' })
    fetchOrder.mockResolvedValue(makeOrder({ printed_at: '2026-12-29T02:00:00Z' }))
    fetchOrderEvents.mockResolvedValue(EVENTS)

    renderScreen()
    expect(await screen.findByText('Đã in')).toBeTruthy()
    const button = screen.getByRole('button', { name: 'In bill' })
    expect(button).toBeEnabled()
    fireEvent.click(button)
    await waitFor(() => expect(printOrderBill).toHaveBeenCalledTimes(1))
    expect(screen.getByText('Đã in')).toBeTruthy()
  })

  it('huỷ bảng chia sẻ thì không đánh dấu đã in', async () => {
    printOrderBill.mockResolvedValue({ outcome: 'cancelled', printedAt: null })
    fetchOrder.mockResolvedValue(makeOrder())
    fetchOrderEvents.mockResolvedValue(EVENTS)

    renderScreen()
    fireEvent.click(await screen.findByRole('button', { name: 'In bill' }))
    await waitFor(() => expect(printOrderBill).toHaveBeenCalledTimes(1))
    expect(screen.queryByText('Đã in')).toBeNull()
  })

  it('chép nội dung đơn có từng dòng phụ thu', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    fetchOrder.mockResolvedValue(
      makeOrder({
        subtotal: 45000,
        adjustment_amount: 0,
        adjustment_note: 'giảm giá, thêm trà',
        total: 45000,
        adjustments,
      }),
    )
    fetchOrderEvents.mockResolvedValue(EVENTS)

    renderScreen()
    fireEvent.click(await screen.findByRole('button', { name: 'Chép nội dung đơn' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
    const text = writeText.mock.calls[0]?.[0] as string
    expect(text).toContain('giảm giá: −5.000đ')
    expect(text).toContain('thêm trà: +5.000đ')
    expect(text).toContain('Tổng: 45.000đ')
  })
})
