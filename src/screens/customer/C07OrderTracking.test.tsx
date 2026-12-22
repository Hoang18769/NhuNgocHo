import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { C07OrderTracking } from './C07OrderTracking'
import type { CustomerOrder } from '@/data/customerOrders'

const fetchOrderByPublicId = vi.fn()
const requestCancelByPublicId = vi.fn()

vi.mock('@/data/customerOrders', () => ({
  fetchOrderByPublicId: (...args: unknown[]) => fetchOrderByPublicId(...args),
  requestCancelByPublicId: (...args: unknown[]) => requestCancelByPublicId(...args),
  claimPaymentByPublicId: vi.fn().mockResolvedValue(undefined),
  respondToProposal: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('@/data/publicSettings', () => ({
  fetchPublicSettings: vi.fn().mockResolvedValue({
    acceptingOrders: true,
    pausedUntil: null,
    waitDefaultMin: 20,
    paymentQrUrl: null,
    paymentMessageTemplate: null,
    shopLat: null,
    shopLng: null,
    deliveryMaxKm: 5,
    deliveryFreeRadiusKm: 2,
    deliveryFreeMinOrder: 50000,
    pickupMinLeadMin: 60,
    pickupMaxAdvanceHours: 24,
  }),
  fillPaymentMessage: (template: string) => template,
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const PUBLIC_ID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'

function order(overrides: Partial<CustomerOrder> = {}): CustomerOrder {
  return {
    id: 5,
    publicId: PUBLIC_ID,
    code: '0812-005',
    type: 'pickup_now',
    status: 'new',
    paymentMethod: 'cash',
    paymentStatus: 'unpaid',
    note: null,
    total: 65_000,
    subtotal: 65_000,
    deliveryFee: 0,
    awaitingCustomer: false,
    customerConfirmedAt: null,
    adjustmentAmount: 0,
    adjustmentNote: null,
    messengerHandoffAt: null,
    deliveryAddress: null,
    recipientName: null,
    cancelRequestedAt: null,
    cancelRequestReason: null,
    cancelRequestLate: false,
    createdAt: '2026-12-09T02:00:00Z',
    approvedAt: '2026-12-09T02:05:00Z',
    readyAt: null,
    completedAt: null,
    cancelledAt: null,
    cancelReason: null,
    estimatedReadyAt: '2026-12-09T02:30:00Z',
    items: [
      {
        id: 9,
        productName: 'Cơm gà',
        unitPrice: 65_000,
        quantity: 1,
        lineTotal: 65_000,
        note: null,
        variants: [],
      },
    ],
    ...overrides,
  }
}

function renderScreen(publicId = PUBLIC_ID) {
  return render(
    <MemoryRouter initialEntries={[`/o/${publicId}`]}>
      <Routes>
        <Route path="/o/:publicId" element={<C07OrderTracking />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('C07OrderTracking — FR-14 xin huỷ đơn', () => {
  it('báo không tìm thấy đơn cho mã sai định dạng mà không gọi RPC', async () => {
    renderScreen('1212-005')

    expect(await screen.findByText('Không tìm thấy đơn')).toBeTruthy()
    expect(fetchOrderByPublicId).not.toHaveBeenCalled()
  })

  it('bắt buộc có lý do và gửi đúng public_id + lý do đã nhập', async () => {
    fetchOrderByPublicId.mockResolvedValue(order())
    requestCancelByPublicId.mockResolvedValue(undefined)

    renderScreen()

    fireEvent.click(await screen.findByRole('button', { name: /Xin huỷ đơn/ }))

    const submit = screen.getByRole('button', { name: 'Gửi yêu cầu huỷ' })
    expect((submit as HTMLButtonElement).disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Đặt nhầm món' }))
    expect(screen.getByDisplayValue('Đặt nhầm món')).toBeTruthy()

    fireEvent.click(submit)

    await waitFor(() => expect(requestCancelByPublicId).toHaveBeenCalledTimes(1))
    expect(requestCancelByPublicId).toHaveBeenCalledWith(PUBLIC_ID, 'Đặt nhầm món')
    expect(
      await screen.findByText('Đã gửi yêu cầu huỷ. Quán sẽ phản hồi trong ít phút.'),
    ).toBeTruthy()
  })

  it('đã gửi rồi thì chỉ hiện trạng thái chờ, kèm cờ huỷ muộn', async () => {
    fetchOrderByPublicId.mockResolvedValue(
      order({
        cancelRequestedAt: '2026-12-09T02:20:00Z',
        cancelRequestReason: 'Chờ lâu quá',
        cancelRequestLate: true,
      }),
    )

    renderScreen()

    expect(await screen.findByText('Đã gửi yêu cầu huỷ đơn')).toBeTruthy()
    expect(screen.getByText(/Chờ lâu quá/)).toBeTruthy()
    expect(
      screen.getByText('Yêu cầu gửi sát giờ nhận nên quán đã được gắn cờ huỷ muộn.'),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Xin huỷ đơn/ })).toBeNull()
  })

  it('không hiện nút xin huỷ với đơn đã hoàn tất', async () => {
    fetchOrderByPublicId.mockResolvedValue(order({ status: 'completed' }))

    renderScreen()

    await screen.findByText('0812-005')
    expect(screen.queryByRole('button', { name: /Xin huỷ đơn/ })).toBeNull()
  })
})
