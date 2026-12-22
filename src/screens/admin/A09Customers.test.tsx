import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { A09Customers } from './A09Customers'
import type { CustomerDetail, CustomerSummary } from '@/data/adminCustomers'

const fetchCustomers = vi.fn()
const fetchCustomerDetail = vi.fn()
const setCustomerStatus = vi.fn()

vi.mock('@/data/adminCustomers', async () => {
  const actual = await vi.importActual<typeof import('@/data/adminCustomers')>(
    '@/data/adminCustomers',
  )
  return {
    ...actual,
    fetchCustomers: (...args: unknown[]) => fetchCustomers(...args),
    fetchCustomerDetail: (...args: unknown[]) => fetchCustomerDetail(...args),
    setCustomerStatus: (...args: unknown[]) => setCustomerStatus(...args),
  }
})

vi.mock('@/data/resetPin', () => ({ adminResetPin: vi.fn() }))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const ROWS = [
  {
    customer_id: 1,
    display_name: 'Lan',
    phone: '0900000001',
    facebook_name: null,
    account_status: 'verified',
    completed_orders: 3,
    total_spent: 150000,
    first_order_at: '2026-12-01T00:00:00Z',
    last_order_at: '2026-12-10T00:00:00Z',
    last_message_at: null,
  },
  {
    customer_id: 2,
    display_name: 'Minh',
    phone: '0900000002',
    facebook_name: null,
    account_status: 'disputed',
    completed_orders: 0,
    total_spent: 0,
    first_order_at: null,
    last_order_at: null,
    last_message_at: null,
  },
] as unknown as CustomerSummary[]

const DETAIL = {
  profile: {
    id: 1,
    display_name: 'Lan',
    phone: '0900000001',
    account_status: 'verified',
    admin_note: 'Ghi chú cũ',
    facebook_name: null,
    created_at: '2026-12-01T00:00:00Z',
    verified_at: null,
  },
  addresses: [
    {
      id: 3,
      label: 'Nhà riêng',
      recipient_name: 'Lan',
      recipient_phone: '0900000001',
      address: '12 Nguyễn Trãi',
      locate_note: 'Đối diện quán cà phê',
      is_default: true,
      last_delivery_fee: 15000,
      last_delivery_fee_note: null,
      last_fee_at: null,
    },
  ],
  orders: [
    {
      id: 77,
      code: '1216-001',
      status: 'completed',
      type: 'pickup_now',
      total: 50000,
      createdAt: '2026-12-10T03:00:00Z',
    },
  ],
  conversationId: 5,
} as unknown as CustomerDetail

function renderScreen(initialEntry = '/admin/customers') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/admin/customers" element={<A09Customers />} />
        <Route path="/admin/customers/:customerId" element={<A09Customers />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('A09Customers — FR-31/FR-32', () => {
  it('lọc hàng đợi tranh chấp bằng tab', async () => {
    fetchCustomers.mockResolvedValue(ROWS)

    renderScreen()

    expect((await screen.findAllByText('Lan')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Minh').length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('tab', { name: /Tranh chấp \(1\)/ }))

    await waitFor(() => {
      expect(screen.queryAllByText('Lan')).toHaveLength(0)
    })
    expect(screen.getAllByText('Minh').length).toBeGreaterThan(0)
  })

  it('điều hướng tab lọc khách bằng phím mũi tên, Home, End', async () => {
    fetchCustomers.mockResolvedValue(ROWS)

    renderScreen()

    const allTab = await screen.findByRole('tab', { name: /Tất cả \(2\)/ })
    const disputedTab = screen.getByRole('tab', { name: /Tranh chấp \(1\)/ })
    allTab.focus()

    fireEvent.keyDown(allTab, { key: 'ArrowRight' })
    await waitFor(() => expect(disputedTab.getAttribute('aria-selected')).toBe('true'))
    expect(document.activeElement).toBe(disputedTab)
    expect(disputedTab.getAttribute('tabindex')).toBe('0')

    fireEvent.keyDown(disputedTab, { key: 'Home' })
    await waitFor(() => expect(allTab.getAttribute('aria-selected')).toBe('true'))

    fireEvent.keyDown(allTab, { key: 'End' })
    await waitFor(() => expect(disputedTab.getAttribute('aria-selected')).toBe('true'))
  })

  it('mở chi tiết: hồ sơ, sổ địa chỉ, đơn gần đây, hội thoại', async () => {
    fetchCustomers.mockResolvedValue(ROWS)
    fetchCustomerDetail.mockResolvedValue(DETAIL)

    renderScreen()

    fireEvent.click(((await screen.findAllByRole('button', { name: 'Lan' }))[0] as HTMLElement))

    const panel = await screen.findByLabelText('Chi tiết khách Lan')
    expect(await within(panel).findByText('12 Nguyễn Trãi')).toBeTruthy()
    expect(within(panel).getByText(/Ghi chú tìm địa chỉ: Đối diện quán cà phê/)).toBeTruthy()
    expect(within(panel).getByText(/Phí giao lần trước: 15\.000đ/)).toBeTruthy()
    expect(within(panel).getByText('#1216-001')).toBeTruthy()
    expect(within(panel).getByRole('link', { name: /Mở hội thoại/ }).getAttribute('href')).toBe(
      '/admin/chat?c=5',
    )
  })

  it('lưu trạng thái và ghi chú qua RPC admin_set_customer_status', async () => {
    fetchCustomers.mockResolvedValue(ROWS)
    fetchCustomerDetail.mockResolvedValue(DETAIL)
    setCustomerStatus.mockResolvedValue(undefined)

    renderScreen()

    fireEvent.click(((await screen.findAllByRole('button', { name: 'Lan' }))[0] as HTMLElement))
    const panel = await screen.findByLabelText('Chi tiết khách Lan')

    fireEvent.change(within(panel).getByLabelText('Trạng thái xác minh'), {
      target: { value: 'disputed' },
    })
    fireEvent.change(within(panel).getByLabelText('Ghi chú nội bộ (khách không thấy)'), {
      target: { value: 'Khách báo thiếu món' },
    })
    fireEvent.click(within(panel).getByRole('button', { name: 'Lưu trạng thái' }))

    await waitFor(() => {
      expect(setCustomerStatus).toHaveBeenCalledWith(1, 'disputed', 'Khách báo thiếu món')
    })
  })

  it('đổi trạng thái ngay trên danh sách cũng đi qua RPC', async () => {
    fetchCustomers.mockResolvedValue(ROWS)
    setCustomerStatus.mockResolvedValue(undefined)

    renderScreen()

    const select = (await screen.findAllByLabelText('Trạng thái của Lan'))[0] as HTMLElement
    fireEvent.change(select, { target: { value: 'unverified' } })

    await waitFor(() => {
      expect(setCustomerStatus).toHaveBeenCalledWith(1, 'unverified')
    })
  })

  it('mở thẳng /admin/customers/1 thì hiện chi tiết, bấm quay lại về danh sách', async () => {
    fetchCustomers.mockResolvedValue(ROWS)
    fetchCustomerDetail.mockResolvedValue(DETAIL)

    renderScreen('/admin/customers/1')

    expect(await screen.findByLabelText('Chi tiết khách Lan')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /Danh sách khách/ }))

    await waitFor(() => {
      expect(screen.queryByLabelText('Chi tiết khách Lan')).toBeNull()
    })
  })
})
