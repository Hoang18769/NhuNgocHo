import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OrderDetail, OrderWithItems } from '@/data/orders'
import { DEFAULT_BILL_TEMPLATE } from '@/lib/billTemplate'

const fetchOrder = vi.fn()
const fetchOrderQueue = vi.fn()
const fetchPrepBoard = vi.fn()
const printOrderBill = vi.fn()
const notifyError = vi.fn()
const notifyInfo = vi.fn()
const notifySuccess = vi.fn()

vi.mock('@/data/orders', async () => {
  const actual = await vi.importActual<typeof import('@/data/orders')>('@/data/orders')
  return {
    ...actual,
    fetchOrder: (...args: unknown[]) => fetchOrder(...args),
    fetchOrderQueue: (...args: unknown[]) => fetchOrderQueue(...args),
  }
})

vi.mock('@/data/orderQueue', async () => {
  const actual = await vi.importActual<typeof import('@/data/orderQueue')>('@/data/orderQueue')
  return {
    ...actual,
    fetchPrepBoard: (...args: unknown[]) => fetchPrepBoard(...args),
  }
})

vi.mock('@/features/admin/billShare', () => ({
  printOrderBill: (...args: unknown[]) => printOrderBill(...args),
}))

vi.mock('@/features/admin/useAdminRealtime', () => ({
  useRealtime: () => ({ status: 'live' }),
  useWakeLock: () => ({ active: true, error: null }),
}))

vi.mock('@/features/admin/useBillTemplate', () => ({
  useBillTemplate: () => ({ templateRef: { current: DEFAULT_BILL_TEMPLATE } }),
}))

vi.mock('@/features/admin/useDialogKeyboard', () => ({
  useDialogKeyboard: vi.fn(),
}))

vi.mock('@/lib/notify', () => ({
  notifyError: (...args: unknown[]) => notifyError(...args),
  notifyInfo: (...args: unknown[]) => notifyInfo(...args),
  notifySuccess: (...args: unknown[]) => notifySuccess(...args),
}))

import { A02Dashboard } from './A02Dashboard'

const ORDER = {
  id: 101,
  code: '2512-101',
  status: 'new',
  type: 'pickup_now',
  payment_status: 'unpaid',
  payment_method: 'cash',
  contact_name: 'Khách Giả',
  contact_phone: '0900000000',
  request_reasons: [],
  items: [
    {
      id: 1,
      quantity: 1,
      product_name: 'Cơm gà',
      line_total: 45000,
      note: null,
    },
  ],
  note: null,
  needs_attention: false,
  attention_reason: null,
  cancel_requested_at: null,
  cancel_request_late: null,
  cancel_request_reason: null,
  request_expires_at: null,
  awaiting_customer: false,
  customer_confirmed_at: null,
  scheduled_for: null,
  estimated_ready_at: '2026-12-30T03:00:00Z',
  ready_at: null,
  total: 45000,
  delivery_fee: 0,
  adjustment_amount: 0,
  adjustment_note: null,
  printed_at: null,
  created_at: '2026-12-30T02:00:00Z',
  updated_at: '2026-12-30T02:00:00Z',
} as unknown as OrderWithItems

const DETAIL = {
  ...ORDER,
  address_locate_note: null,
  adjustments: [],
} as unknown as OrderDetail

function LocationDisplay() {
  const location = useLocation()
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>
}

function renderDashboard() {
  return render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route path="/admin" element={<A02Dashboard />} />
        <Route path="/admin/chat" element={<LocationDisplay />} />
      </Routes>
    </MemoryRouter>,
  )
}

async function openPicker(container: HTMLElement) {
  const items = container.querySelector('.admin-order-card__items') as HTMLElement
  vi.useFakeTimers()
  fireEvent.pointerDown(items, { clientX: 10, clientY: 20, pointerType: 'touch', button: 0 })
  await act(async () => {
    vi.advanceTimersByTime(500)
  })
  vi.useRealTimers()
  const dialog = screen.getByRole('dialog', { name: 'Thao tác đơn' })
  return dialog
}

beforeEach(() => {
  vi.clearAllMocks()
  fetchOrderQueue.mockResolvedValue([ORDER])
  fetchPrepBoard.mockResolvedValue([])
  fetchOrder.mockResolvedValue(DETAIL)
  printOrderBill.mockResolvedValue({ outcome: 'native', printedAt: '2026-12-30T04:00:00Z' })
})

afterEach(() => {
  vi.useRealTimers()
  cleanup()
  delete (document as unknown as { elementFromPoint?: unknown }).elementFromPoint
})

describe('A02Dashboard long-press chọn app in', () => {
  it('hold 500ms hiện 3 app + ô huỷ; kéo thả vào FlashLabel Pro in đúng app đó', async () => {
    const { container } = renderDashboard()
    await screen.findByText('#2512-101')
    await openPicker(container)
    expect(screen.getByText('Aiyin')).toBeInTheDocument()
    expect(screen.getByText('FlashLabel Pro')).toBeInTheDocument()
    expect(screen.getByText('HerePrint')).toBeInTheDocument()
    expect(screen.getByText('Nhắn khách')).toBeInTheDocument()
    expect(container.querySelector('[data-print-cancel]')).not.toBeNull()
    expect(container.querySelector('[data-print-cancel]')?.getAttribute('aria-label')).toBe('Huỷ thao tác')

    const flash = container.querySelector('[data-print-app="flashlabel"]') as HTMLElement
    ;(document as unknown as { elementFromPoint: () => HTMLElement }).elementFromPoint = () => flash
    act(() => {
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: 80, clientY: 400, bubbles: true }))
    })
    expect(flash.className).toContain('is-active')
    act(() => {
      window.dispatchEvent(new MouseEvent('pointerup', { clientX: 80, clientY: 400, bubbles: true }))
    })
    await waitFor(() => expect(printOrderBill).toHaveBeenCalledTimes(1))
    expect(printOrderBill).toHaveBeenCalledWith(DETAIL, DEFAULT_BILL_TEMPLATE, {
      printMode: 'auto',
      printApp: 'flashlabel',
    })
    expect(screen.queryByRole('dialog', { name: 'Thao tác đơn' })).toBeNull()
    await screen.findByText('Đã in')
  })

  it('kéo vào nút Nhắn khách mở chat theo đơn đó', async () => {
    const { container } = renderDashboard()
    await screen.findByText('#2512-101')
    await openPicker(container)
    const chat = container.querySelector('[data-print-chat]') as HTMLElement
    ;(document as unknown as { elementFromPoint: () => HTMLElement }).elementFromPoint = () => chat
    act(() => {
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: 250, clientY: 360, bubbles: true }))
    })
    expect(chat.className).toContain('is-active')
    act(() => {
      window.dispatchEvent(new MouseEvent('pointerup', { clientX: 250, clientY: 360, bubbles: true }))
    })
    expect(printOrderBill).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/admin/chat?order=101'))
  })

  it('thả vào ô X đỏ thì huỷ, không gọi in', async () => {
    const { container } = renderDashboard()
    await screen.findByText('#2512-101')
    await openPicker(container)
    const cancel = container.querySelector('[data-print-cancel]') as HTMLElement
    ;(document as unknown as { elementFromPoint: () => HTMLElement }).elementFromPoint = () => cancel
    act(() => {
      window.dispatchEvent(new MouseEvent('pointerup', { clientX: 80, clientY: 500, bubbles: true }))
    })
    expect(printOrderBill).not.toHaveBeenCalled()
    expect(notifyInfo).toHaveBeenCalledWith('Đã huỷ.')
    expect(screen.queryByRole('dialog', { name: 'Thao tác đơn' })).toBeNull()
  })

  it('thả tay trước 500ms không mở bảng chọn app', async () => {
    const { container } = renderDashboard()
    await screen.findByText('#2512-101')
    const items = container.querySelector('.admin-order-card__items') as HTMLElement
    vi.useFakeTimers()
    fireEvent.pointerDown(items, { clientX: 10, clientY: 20, pointerType: 'touch', button: 0 })
    await act(async () => {
      vi.advanceTimersByTime(200)
    })
    fireEvent.pointerUp(items)
    await act(async () => {
      vi.advanceTimersByTime(400)
    })
    vi.useRealTimers()
    expect(screen.queryByRole('dialog', { name: 'Thao tác đơn' })).toBeNull()
  })

  it('chặn context-menu/copy trong thẻ đơn nhưng cho phép ở mã đơn', async () => {
    const { container } = renderDashboard()
    await screen.findByText('#2512-101')
    const items = container.querySelector('.admin-order-card__items') as HTMLElement
    const code = container.querySelector('.admin-order-card__code') as HTMLElement
    expect(code).not.toBeNull()
    expect(fireEvent.contextMenu(items)).toBe(false)
    expect(fireEvent.contextMenu(code)).toBe(true)
  })

  it('hiện badge Quá hạn cho đơn đặt quá 2 giờ, không hiện cho đơn mới', async () => {
    const now = Date.now()
    const overdue = {
      ...ORDER,
      id: 201,
      code: '2512-201',
      created_at: new Date(now - 2 * 60 * 60 * 1000 - 1000).toISOString(),
    } as unknown as OrderWithItems
    const fresh = {
      ...ORDER,
      id: 202,
      code: '2512-202',
      created_at: new Date(now - 60 * 1000).toISOString(),
    } as unknown as OrderWithItems
    fetchOrderQueue.mockResolvedValue([overdue, fresh])
    const { container } = renderDashboard()
    await screen.findByText('#2512-201')
    const overdueCard = screen.getByText('#2512-201').closest('.admin-order-card') as HTMLElement
    const freshCard = screen.getByText('#2512-202').closest('.admin-order-card') as HTMLElement
    expect(overdueCard.textContent).toContain('Quá hạn')
    expect(freshCard.textContent).not.toContain('Quá hạn')
    expect(container.querySelector('.admin-badge--danger')?.textContent).toBe('Quá hạn')
  })
})
