import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CartProvider } from '@/features/cart'
import { CART_KEY, CART_ORDER_KEY } from '@/features/cartModel'
import { C05Checkout } from './C05Checkout'
import type { CustomerAddress } from '@/data/customerProfile'
import type { PublicSettings } from '@/data/publicSettings'
import { distanceKm, formatDistanceKm } from '@/lib/geo'

const fetchAddresses = vi.fn()
const addAddress = vi.fn()
const fetchPublicSettings = vi.fn()
const placeOrder = vi.fn()
const searchAddresses = vi.fn()

vi.mock('@/data/customerAuth', async () => {
  const actual = await vi.importActual<typeof import('@/data/customerAuth')>(
    '@/data/customerAuth',
  )
  return {
    ...actual,
    getCurrentCustomer: vi.fn().mockResolvedValue({
      id: 1,
      phone: '0900000000',
      display_name: 'Khách thử',
      account_status: 'verified',
    }),
  }
})
vi.mock('@/data/customerProfile', async () => {
  const actual = await vi.importActual<typeof import('@/data/customerProfile')>(
    '@/data/customerProfile',
  )
  return {
    ...actual,
    fetchAddresses: (...args: unknown[]) => fetchAddresses(...args),
    addAddress: (...args: unknown[]) => addAddress(...args),
  }
})
vi.mock('@/data/publicSettings', async () => {
  const actual = await vi.importActual<typeof import('@/data/publicSettings')>(
    '@/data/publicSettings',
  )
  return {
    ...actual,
    fetchPublicSettings: (...args: unknown[]) => fetchPublicSettings(...args),
  }
})
vi.mock('@/data/checkout', async () => {
  const actual = await vi.importActual<typeof import('@/data/checkout')>('@/data/checkout')
  return {
    ...actual,
    placeOrder: (...args: unknown[]) => placeOrder(...args),
  }
})
vi.mock('@/lib/notify', () => ({
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}))
vi.mock('@/lib/geocoding', async () => {
  const actual = await vi.importActual<typeof import('@/lib/geocoding')>('@/lib/geocoding')
  return {
    ...actual,
    searchAddresses: (...args: unknown[]) => searchAddresses(...args),
  }
})
vi.mock('@/features/MapPicker', () => ({
  MapPicker: ({ onChange }: { onChange: (next: { lat: number | null; lng: number | null }) => void }) => (
    <div>
      <button type="button" onClick={() => onChange({ lat: 10.792, lng: 106.708 })}>
        Ghim gần
      </button>
      <button type="button" onClick={() => onChange({ lat: 10.9, lng: 106.8 })}>
        Ghim xa
      </button>
    </div>
  ),
}))

const SETTINGS: PublicSettings = {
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
}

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

beforeEach(() => {
  localStorage.setItem(
    CART_KEY,
    JSON.stringify([
      {
        key: 'k1',
        productId: 101,
        name: 'Kimbap',
        unit: 'cuộn',
        imageUrl: null,
        basePrice: 30000,
        choices: [],
        quantity: 1,
        note: '',
      },
    ]),
  )
  localStorage.setItem(CART_ORDER_KEY, JSON.stringify({ orderType: 'delivery', orderNote: '' }))
  searchAddresses.mockResolvedValue([])
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.clearAllMocks()
})

function renderCheckout() {
  return render(
    <MemoryRouter initialEntries={['/checkout']}>
      <CartProvider>
        <C05Checkout />
      </CartProvider>
    </MemoryRouter>,
  )
}

function readScheduledPicker(): string {
  const pad = (value: string) => value.padStart(2, '0')
  const value = (label: string) =>
    (screen.getByLabelText(label) as HTMLSelectElement).value
  return `${value('Năm lấy món')}-${pad(value('Tháng lấy món'))}-${pad(value('Ngày lấy món'))}T${pad(value('Giờ lấy món'))}:${pad(value('Phút lấy món'))}`
}

describe('C05Checkout — FR-07 giao hàng', () => {
  it('chọn sẵn địa chỉ mặc định, hiện ghi chú tìm địa chỉ và khoảng cách, gửi kèm toạ độ + addressId', async () => {
    fetchAddresses.mockResolvedValue([ADDRESS])
    fetchPublicSettings.mockResolvedValue(SETTINGS)
    placeOrder.mockResolvedValue({ publicId: 'pub-1' })

    renderCheckout()

    expect(await screen.findByText(/Cổng xanh/)).toBeTruthy()
    expect(await screen.findByText(/Cách quán/)).toBeTruthy()
    expect(screen.getByDisplayValue('12 Nguyễn Trãi')).toBeTruthy()

    const submit = screen.getByRole('button', { name: 'Gửi yêu cầu cho quán' })
    await waitFor(() => expect((submit as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(submit)

    await waitFor(() => expect(placeOrder).toHaveBeenCalledTimes(1))
    expect(placeOrder.mock.calls[0]?.[0]).toMatchObject({
      type: 'delivery',
      delivery: {
        address: '12 Nguyễn Trãi',
        recipientName: 'Khách thử',
        recipientPhone: '0900000000',
        lat: 10.792,
        lng: 106.708,
        addressId: 3,
      },
    })
  })

  it('chặn gửi khi địa chỉ chưa ghim vị trí và mở khoá sau khi ghim trên bản đồ', async () => {
    fetchAddresses.mockResolvedValue([{ ...ADDRESS, lat: null, lng: null }])
    fetchPublicSettings.mockResolvedValue(SETTINGS)

    renderCheckout()

    const submit = await screen.findByRole('button', { name: 'Gửi yêu cầu cho quán' })
    expect(await screen.findByText(/Vui lòng ghim vị trí giao hàng/)).toBeTruthy()
    expect((submit as HTMLButtonElement).disabled).toBe(true)
    expect(placeOrder).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Ghim gần' }))
    expect(await screen.findByText(/Cách quán/)).toBeTruthy()
    expect((submit as HTMLButtonElement).disabled).toBe(false)
  })

  it('chặn gửi khi khoảng cách vượt quá delivery_max_km', async () => {
    fetchAddresses.mockResolvedValue([{ ...ADDRESS, lat: 10.9, lng: 106.8 }])
    fetchPublicSettings.mockResolvedValue(SETTINGS)

    renderCheckout()

    expect(await screen.findByText(/vượt quá phạm vi giao hàng tối đa 5,00 km/)).toBeTruthy()
    const submit = screen.getByRole('button', { name: 'Gửi yêu cầu cho quán' }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)
  })

  it('báo lỗi cấu hình giao hàng, có nút Thử lại và không cho gửi khi chưa tải được', async () => {
    fetchAddresses.mockResolvedValue([ADDRESS])
    fetchPublicSettings.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(SETTINGS)

    renderCheckout()

    expect(await screen.findByText(/Chưa tải được cấu hình giao hàng/)).toBeTruthy()
    const submit = screen.getByRole('button', { name: 'Gửi yêu cầu cho quán' }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByText(/Cách quán/)).toBeTruthy()
    await waitFor(() => expect(submit.disabled).toBe(false))
  })

  it('chọn gợi ý địa chỉ OSM thì tự ghim toạ độ và tính lại khoảng cách', async () => {
    fetchAddresses.mockResolvedValue([ADDRESS])
    fetchPublicSettings.mockResolvedValue(SETTINGS)
    placeOrder.mockResolvedValue({ publicId: 'pub-2' })
    searchAddresses.mockResolvedValue([
      {
        id: 'W9',
        label: '99 Lê Lợi, Quận 1, TP. Hồ Chí Minh',
        lat: 10.774,
        lng: 106.702,
      },
    ])

    renderCheckout()

    const addressField = await screen.findByDisplayValue('12 Nguyễn Trãi')
    fireEvent.change(addressField, { target: { value: '99 Le Loi' } })
    const suggestion = await screen.findByRole(
      'button',
      { name: /99 Lê Lợi, Quận 1/ },
      { timeout: 3000 },
    )
    fireEvent.click(suggestion)

    expect(screen.getByDisplayValue('99 Lê Lợi, Quận 1, TP. Hồ Chí Minh')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /99 Lê Lợi, Quận 1/ })).toBeNull()
    const expectedDistance = formatDistanceKm(distanceKm(10.7769, 106.7009, 10.774, 106.702))
    expect(await screen.findByText(new RegExp(`Khoảng cách tạm tính ${expectedDistance}`))).toBeTruthy()

    const submit = screen.getByRole('button', { name: 'Gửi yêu cầu cho quán' })
    await waitFor(() => expect((submit as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(submit)

    await waitFor(() => expect(placeOrder).toHaveBeenCalledTimes(1))
    expect(placeOrder.mock.calls[0]?.[0]).toMatchObject({
      type: 'delivery',
      delivery: {
        address: '99 Lê Lợi, Quận 1, TP. Hồ Chí Minh',
        lat: 10.774,
        lng: 106.702,
        addressId: null,
      },
    })
  })

  it('gợi ý OSM thiếu số nhà vẫn giữ số nhà khách gõ khi chọn', async () => {
    fetchAddresses.mockResolvedValue([ADDRESS])
    fetchPublicSettings.mockResolvedValue(SETTINGS)
    searchAddresses.mockResolvedValue([
      {
        id: 'N1',
        label: 'Lê Lợi, Bến Nghé, Quận 1, Thành phố Hồ Chí Minh',
        lat: 10.774,
        lng: 106.702,
      },
    ])

    renderCheckout()

    const addressField = await screen.findByDisplayValue('12 Nguyễn Trãi')
    fireEvent.change(addressField, { target: { value: '99 Lê Lợi' } })
    const suggestion = await screen.findByRole(
      'button',
      { name: /99 Lê Lợi, Bến Nghé/ },
      { timeout: 3000 },
    )
    fireEvent.click(suggestion)

    expect(
      screen.getByDisplayValue('99 Lê Lợi, Bến Nghé, Quận 1, Thành phố Hồ Chí Minh'),
    ).toBeTruthy()
  })
})

describe('C05Checkout — hẹn giờ lấy và kiểm tra trường bắt buộc', () => {
  it('mở sẵn đơn hẹn giờ lấy có ngày hiện tại, giờ +60 phút, định dạng 24h và gửi được đơn', async () => {
    localStorage.setItem(
      CART_ORDER_KEY,
      JSON.stringify({ orderType: 'pickup_scheduled', orderNote: '' }),
    )
    fetchAddresses.mockResolvedValue([])
    fetchPublicSettings.mockResolvedValue(SETTINGS)
    placeOrder.mockResolvedValue({ publicId: 'pub-ps' })

    const before = Date.now()
    renderCheckout()

    const selected = readScheduledPicker()
    expect(selected).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    const parsed = new Date(`${selected}:00`).getTime()
    expect(parsed).toBeGreaterThanOrEqual(before + 60 * 60_000)
    expect(parsed).toBeLessThanOrEqual(before + 61 * 60_000 + 90_000)

    const expectedDate = new Date(before + 60 * 60_000)
    expect((screen.getByLabelText('Năm lấy món') as HTMLSelectElement).value).toBe(
      String(expectedDate.getFullYear()),
    )
    expect((screen.getByLabelText('Tháng lấy món') as HTMLSelectElement).value).toBe(
      String(expectedDate.getMonth() + 1).padStart(2, '0'),
    )
    expect((screen.getByLabelText('Ngày lấy món') as HTMLSelectElement).value).toBe(
      String(expectedDate.getDate()).padStart(2, '0'),
    )
    expect((screen.getByLabelText('Giờ lấy món') as HTMLSelectElement).options.length).toBe(24)
    expect(screen.getByText('Định dạng 24 giờ', { exact: false })).toBeTruthy()

    fireEvent.change(screen.getByLabelText(/Tên người nhận/), {
      target: { value: 'Khách thử' },
    })
    fireEvent.change(screen.getByLabelText(/Số điện thoại/), {
      target: { value: '0900000000' },
    })
    await waitFor(() => expect(fetchPublicSettings).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu cho quán' }))

    await waitFor(() => expect(placeOrder).toHaveBeenCalledTimes(1))
    expect(placeOrder.mock.calls[0]?.[0]).toMatchObject({
      type: 'pickup_scheduled',
      scheduledFor: selected,
      contactName: 'Khách thử',
      contactPhone: '0900000000',
    })
  })

  it('nhận SĐT có dấu ngoặc/khoảng trắng như lúc đăng ký và gửi dạng đã chuẩn hoá', async () => {
    fetchAddresses.mockResolvedValue([ADDRESS])
    fetchPublicSettings.mockResolvedValue(SETTINGS)
    placeOrder.mockResolvedValue({ publicId: 'pub-phone' })

    renderCheckout()

    const phoneInput = await screen.findByLabelText(/Số điện thoại/)
    fireEvent.change(phoneInput, { target: { value: '(090) 123 4567' } })
    const submit = screen.getByRole('button', { name: 'Gửi yêu cầu cho quán' })
    await waitFor(() => expect((submit as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(submit)

    await waitFor(() => expect(placeOrder).toHaveBeenCalledTimes(1))
    expect(placeOrder.mock.calls[0]?.[0]).toMatchObject({
      type: 'delivery',
      contactPhone: '0901234567',
      delivery: { recipientPhone: '0901234567' },
    })
  })

  it('liệt kê rõ trường thiếu ở đơn giao thay vì chỉ báo chung chung', async () => {
    fetchAddresses.mockResolvedValue([ADDRESS])
    fetchPublicSettings.mockResolvedValue(SETTINGS)

    renderCheckout()

    const nameInput = await screen.findByLabelText(/Tên người nhận/)
    const phoneInput = screen.getByLabelText(/Số điện thoại/)
    const addressInput = screen.getByDisplayValue('12 Nguyễn Trãi')
    fireEvent.change(nameInput, { target: { value: '' } })
    fireEvent.change(phoneInput, { target: { value: '' } })
    fireEvent.change(addressInput, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu cho quán' }))

    expect(
      await screen.findByText(
        'Vui lòng kiểm tra các trường bắt buộc ở trên: tên người nhận, số điện thoại hợp lệ, địa chỉ giao hàng.',
      ),
    ).toBeTruthy()
    expect(placeOrder).not.toHaveBeenCalled()
  })
})
