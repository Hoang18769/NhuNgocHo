import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { A08Settings } from './A08Settings'
import { SETTING_GROUPS } from '@/data/settings'
import type { OpeningHour, SettingRow } from '@/data/settings'

const fetchShopSettings = vi.fn()
const fetchOpeningHours = vi.fn()
const saveOpeningHour = vi.fn()
const saveSettingValue = vi.fn()
const fetchAcceptingState = vi.fn()
const fetchClosedDates = vi.fn()
const addClosedDate = vi.fn()
const removeClosedDate = vi.fn()
const setAccepting = vi.fn()
const todayInShopTimeZone = vi.fn()

vi.mock('@/data/settings', async () => {
  const actual = await vi.importActual<typeof import('@/data/settings')>('@/data/settings')
  return {
    ...actual,
    fetchShopSettings: (...args: unknown[]) => fetchShopSettings(...args),
    fetchOpeningHours: (...args: unknown[]) => fetchOpeningHours(...args),
    saveOpeningHour: (...args: unknown[]) => saveOpeningHour(...args),
    saveSettingValue: (...args: unknown[]) => saveSettingValue(...args),
  }
})

vi.mock('@/data/shopState', async () => {
  const actual = await vi.importActual<typeof import('@/data/shopState')>('@/data/shopState')
  return {
    ...actual,
    fetchAcceptingState: (...args: unknown[]) => fetchAcceptingState(...args),
    fetchClosedDates: (...args: unknown[]) => fetchClosedDates(...args),
    addClosedDate: (...args: unknown[]) => addClosedDate(...args),
    removeClosedDate: (...args: unknown[]) => removeClosedDate(...args),
    setAccepting: (...args: unknown[]) => setAccepting(...args),
    todayInShopTimeZone: (...args: unknown[]) => todayInShopTimeZone(...args),
  }
})

vi.mock('@/data/storage', () => ({ uploadProductImage: vi.fn() }))
vi.mock('@/lib/notify', () => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const HOURS = Array.from({ length: 7 }, (_, index) => ({
  id: index + 1,
  dow: index,
  open_time: '09:00:00',
  close_time: '21:00:00',
})) as unknown as OpeningHour[]

function makeSettings(): SettingRow[] {
  return SETTING_GROUPS.flatMap((group) => group.fields).map((field) => ({
    key: field.key,
    value: field.kind === 'boolean' ? false : field.kind === 'number' ? 0 : '',
    description: '',
  })) as unknown as SettingRow[]
}

function renderSettings() {
  return render(
    <MemoryRouter>
      <A08Settings />
    </MemoryRouter>,
  )
}

describe('A08Settings — FR-40/FR-41', () => {
  beforeEach(() => {
    fetchShopSettings.mockResolvedValue(makeSettings())
    fetchOpeningHours.mockResolvedValue(HOURS)
    fetchAcceptingState.mockResolvedValue({ accepting: true, pausedUntil: null })
    fetchClosedDates.mockResolvedValue([])
    todayInShopTimeZone.mockReturnValue('2026-12-19')
    saveOpeningHour.mockResolvedValue(undefined)
    saveSettingValue.mockResolvedValue(undefined)
    addClosedDate.mockResolvedValue(undefined)
    removeClosedDate.mockResolvedValue(undefined)
    setAccepting.mockResolvedValue(undefined)
  })

  it('giờ mở cửa mặc định ẩn, hiện ô giờ khi bấm tiêu đề', async () => {
    renderSettings()

    const toggle = await screen.findByRole('button', { name: /Giờ mở cửa/ })
    const panel = document.getElementById('admin-opening-hours')
    expect(panel).toBeTruthy()
    expect((panel as HTMLElement).hidden).toBe(true)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(toggle)

    await waitFor(() => expect((panel as HTMLElement).hidden).toBe(false))
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByLabelText('Giờ mở Chủ nhật')).toBeTruthy()
    expect(screen.getByLabelText('Giờ đóng Chủ nhật')).toBeTruthy()
  })

  it('xếp nhóm vận hành trước, nhóm ít thay đổi (giao hàng, pickup, thanh toán) ở cuối', async () => {
    renderSettings()

    await screen.findByText('Vĩ độ quán')

    const requestTitle = screen.getByText('Request')
    const cancelTitle = screen.getByText('Huỷ')
    const deliveryTitle = screen.getByText('Giao hàng')
    const pickupTitle = screen.getByText('Pickup')
    const paymentTitle = screen.getByText('Thanh toán')

    const follows = (earlier: HTMLElement, later: HTMLElement) =>
      Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING)

    expect(follows(requestTitle, deliveryTitle)).toBe(true)
    expect(follows(cancelTitle, deliveryTitle)).toBe(true)
    expect(follows(deliveryTitle, pickupTitle)).toBe(true)
    expect(follows(pickupTitle, paymentTitle)).toBe(true)

    expect(screen.getByText('Kinh độ quán')).toBeTruthy()
    expect(screen.getByText('Ảnh QR MoMo')).toBeTruthy()
    expect(screen.getByText(/Khoảng cách giao tối đa/)).toBeTruthy()
    expect(screen.getByText(/Đơn tối thiểu cho pickup hẹn giờ/)).toBeTruthy()
  })
})
