import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { C09Account } from './C09Account'
import type { CustomerAddress } from '@/data/customerProfile'

const fetchAddresses = vi.fn()
const updateAddress = vi.fn()
const addAddress = vi.fn()
const searchAddresses = vi.fn()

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
vi.mock('@/data/publicSettings', () => ({
  fetchPublicSettings: vi.fn().mockResolvedValue({
    acceptingOrders: true,
    pausedUntil: null,
    waitDefaultMin: 20,
    paymentQrUrl: null,
    paymentMessageTemplate: null,
    shopLat: 10.7769,
    shopLng: 106.7009,
    deliveryMaxKm: 5,
    deliveryFreeRadiusKm: 2,
    deliveryFreeMinOrder: 50000,
    pickupMinLeadMin: 60,
    pickupMaxAdvanceHours: 24,
  }),
}))
vi.mock('@/features/MapPicker', () => ({
  MapPicker: () => <div data-testid="map-picker" />,
}))
vi.mock('@/lib/geocoding', async () => {
  const actual = await vi.importActual<typeof import('@/lib/geocoding')>('@/lib/geocoding')
  return {
    ...actual,
    searchAddresses: (...args: unknown[]) => searchAddresses(...args),
  }
})

beforeEach(() => {
  searchAddresses.mockResolvedValue([])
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
  lat: 10.792,
  lng: 106.708,
  locate_note: 'Cổng xanh',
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

    expect(await screen.findByText(/Cổng xanh/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Sửa$/ }))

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
      lat: 10.792,
      lng: 106.708,
      locate_note: 'Cổng xanh',
    })
    expect(await screen.findByText('Đã cập nhật địa chỉ.')).toBeTruthy()
    expect(addAddress).not.toHaveBeenCalled()
  })

  it('cảnh báo địa chỉ cũ chưa ghim vị trí cần ghim lại trước khi giao', async () => {
    fetchAddresses.mockResolvedValue([{ ...ADDRESS, lat: null, lng: null, locate_note: null }])

    renderScreen()

    expect(
      await screen.findByText(/Chưa ghim vị trí — bấm Sửa để ghim lại trước khi dùng địa chỉ này để giao hàng\./),
    ).toBeTruthy()
  })

  it('chọn gợi ý địa chỉ OSM thì tự điền toạ độ khi lưu', async () => {
    fetchAddresses.mockResolvedValue([ADDRESS])
    updateAddress.mockResolvedValue(undefined)
    searchAddresses.mockResolvedValue([
      {
        id: 'W2',
        label: '45 Lê Lợi, Quận 1, TP. Hồ Chí Minh',
        lat: 10.774,
        lng: 106.702,
      },
    ])

    renderScreen()

    expect(await screen.findByText(/Cổng xanh/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Sửa$/ }))
    expect(await screen.findByText('Sửa địa chỉ')).toBeTruthy()

    const street = screen.getByDisplayValue('12 Nguyễn Trãi')
    fireEvent.change(street, { target: { value: '45 Le Loi' } })
    const suggestion = await screen.findByRole(
      'button',
      { name: /45 Lê Lợi, Quận 1/ },
      { timeout: 3000 },
    )
    fireEvent.click(suggestion)

    expect(screen.getByDisplayValue('45 Lê Lợi, Quận 1, TP. Hồ Chí Minh')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

    await waitFor(() => expect(updateAddress).toHaveBeenCalledTimes(1))
    expect(updateAddress).toHaveBeenCalledWith(
      3,
      expect.objectContaining({
        address: '45 Lê Lợi, Quận 1, TP. Hồ Chí Minh',
        lat: 10.774,
        lng: 106.702,
      }),
    )
  })
})
