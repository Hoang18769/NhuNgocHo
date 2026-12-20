import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { A03OrderDetail } from './A03OrderDetail'
import type { OrderDetail, OrderEvent } from '@/data/orders'

const fetchOrder = vi.fn()
const fetchOrderEvents = vi.fn()

vi.mock('@/data/orders', async () => {
  const actual = await vi.importActual<typeof import('@/data/orders')>('@/data/orders')
  return {
    ...actual,
    fetchOrder: (...args: unknown[]) => fetchOrder(...args),
    fetchOrderEvents: (...args: unknown[]) => fetchOrderEvents(...args),
  }
})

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
