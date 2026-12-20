import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { C10Orders } from './C10Orders'
import { CartProvider } from '@/features/cart'
import type { CustomerOrder } from '@/data/customerOrders'

const fetchCustomerOrders = vi.fn()
const fetchReorderLines = vi.fn()

vi.mock('@/data/customerAuth', () => ({
  getCurrentCustomer: vi.fn().mockResolvedValue({
    id: 1,
    phone: '0900000000',
    display_name: 'Khách thử',
    account_status: 'verified',
  }),
}))
vi.mock('@/data/customerOrders', () => ({
  fetchCustomerOrders: (...args: unknown[]) => fetchCustomerOrders(...args),
}))
vi.mock('@/data/reorder', () => ({
  fetchReorderLines: (...args: unknown[]) => fetchReorderLines(...args),
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function order(overrides: Partial<CustomerOrder> = {}): CustomerOrder {
  return {
    id: 5,
    publicId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
    code: '0812-005',
    type: 'pickup_now',
    status: 'completed',
    paymentMethod: 'cash',
    paymentStatus: 'paid',
    note: null,
    total: 55_000,
    subtotal: 55_000,
    deliveryFee: 0,
    awaitingCustomer: false,
    customerConfirmedAt: null,
    adjustmentAmount: 0,
    adjustmentNote: null,
    messengerHandoffAt: null,
    deliveryAddress: null,
    recipientName: null,
    createdAt: '2026-12-08T10:00:00Z',
    approvedAt: null,
    readyAt: null,
    completedAt: '2026-12-08T10:30:00Z',
    cancelledAt: null,
    cancelReason: null,
    cancelRequestedAt: null,
    cancelRequestReason: null,
    cancelRequestLate: false,
    estimatedReadyAt: null,
    items: [
      { id: 9, productName: 'Cơm gà', unitPrice: 55_000, quantity: 1, lineTotal: 55_000, note: null, variants: [] },
    ],
    ...overrides,
  }
}

function renderScreen() {
  return render(
    <MemoryRouter>
      <CartProvider>
        <C10Orders />
      </CartProvider>
    </MemoryRouter>,
  )
}

describe('C10Orders — FR-13 đặt lại đơn', () => {
  it('chỉ hiện “Đặt lại” cho đơn đã xong, và thêm món vào giỏ theo giá hiện tại', async () => {
    fetchCustomerOrders.mockResolvedValue([
      order({ id: 5, status: 'completed', code: '0812-005' }),
      order({ id: 6, status: 'new', code: '0812-006' }),
    ])
    fetchReorderLines.mockResolvedValue({
      lines: [
        {
          productId: 1,
          name: 'Cơm gà',
          unit: 'phần',
          imageUrl: null,
          basePrice: 60_000,
          choices: [],
          quantity: 1,
          note: '',
        },
      ],
      skipped: [],
      warnings: [],
    })

    renderScreen()

    const reorderButtons = await screen.findAllByRole('button', { name: /Đặt lại/ })
    expect(reorderButtons).toHaveLength(1)

    // Bộ đếm nằm cạnh tab lọc; 3 ô thống kê tóm tắt đã bỏ.
    expect(screen.getByRole('button', { name: 'Tất cả (2)' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Đang làm (1)' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Hoàn tất (1)' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Chờ duyệt (0)' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Đã huỷ (0)' })).toBeTruthy()
    expect(screen.queryByText('Tổng đơn')).toBeNull()
    expect(screen.queryByText('Đơn gần nhất')).toBeNull()

    fireEvent.click(reorderButtons[0]!)

    expect(fetchReorderLines).toHaveBeenCalledWith(5)
    expect(
      await screen.findByText(/Đã thêm 1 món vào giỏ theo giá hiện tại/),
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Tới thanh toán' })).toBeTruthy()
  })

  it('báo rõ khi món trong đơn cũ không còn bán', async () => {
    fetchCustomerOrders.mockResolvedValue([order({ id: 7, status: 'cancelled', code: '0812-007' })])
    fetchReorderLines.mockResolvedValue({ lines: [], skipped: ['Cơm gà'], warnings: [] })

    renderScreen()

    fireEvent.click(await screen.findByRole('button', { name: /Đặt lại/ }))

    expect(await screen.findByText(/Món trong đơn này không còn bán: Cơm gà/)).toBeTruthy()
  })
})
