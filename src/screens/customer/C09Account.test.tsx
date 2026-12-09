import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { C09Account } from './C09Account'
import type { CustomerAddress } from '@/data/customerProfile'

const fetchAddresses = vi.fn()
const updateAddress = vi.fn()
const addAddress = vi.fn()

vi.mock('@/data/customerAuth', () => ({
  getCurrentCustomer: vi.fn().mockResolvedValue({
    id: 1,
    phone: '0900000000',
    display_name: 'Khách thử',
    account_status: 'verified',
  }),
}))
vi.mock('@/data/customerProfile', async () => {
  const actual = await vi.importActual<typeof import('@/data/customerProfile')>(
    '@/data/customerProfile',
  )
  return {
    ...actual,
    fetchAddresses: (...args: unknown[]) => fetchAddresses(...args),
    updateAddress: (...args: unknown[]) => updateAddress(...args),
    addAddress: (...args: unknown[]) => addAddress(...args),
    setDefaultAddress: vi.fn().mockResolvedValue(undefined),
    removeAddress: vi.fn().mockResolvedValue(undefined),
  }
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const ADDRESS: CustomerAddress = {
  id: 3,
  customer_id: 1,
  label: 'Nhà riêng',
  recipient_name: 'Khách thử',
  recipient_phone: '0900000000',
  address: '12 Nguyễn Trãi',
  is_default: true,
  created_at: '2026-12-01T00:00:00Z',
  last_delivery_fee: null,
  last_delivery_fee_note: null,
  last_fee_at: null,
} as unknown as CustomerAddress

function renderScreen() {
  return render(
    <MemoryRouter>
      <C09Account />
    </MemoryRouter>,
  )
}

describe('C09Account — FR-19 sửa địa chỉ', () => {
  it('mở form đã điền sẵn và lưu thay đổi qua updateAddress', async () => {
    fetchAddresses.mockResolvedValue([ADDRESS])
    updateAddress.mockResolvedValue(undefined)

    renderScreen()

    fireEvent.click(await screen.findByRole('button', { name: /Sửa$/ }))

    expect(await screen.findByText('Sửa địa chỉ')).toBeTruthy()
    const street = screen.getByDisplayValue('12 Nguyễn Trãi')
    fireEvent.change(street, { target: { value: '45 Lê Lợi' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

    await waitFor(() => expect(updateAddress).toHaveBeenCalledTimes(1))
    expect(updateAddress).toHaveBeenCalledWith(3, {
      label: 'Nhà riêng',
      recipient_name: 'Khách thử',
      recipient_phone: '0900000000',
      address: '45 Lê Lợi',
    })
    expect(await screen.findByText('Đã cập nhật địa chỉ.')).toBeTruthy()
    expect(addAddress).not.toHaveBeenCalled()
  })
})
