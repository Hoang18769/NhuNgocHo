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
const saveBillTemplate = vi.fn()
const savePrintMode = vi.fn()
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
    saveBillTemplate: (...args: unknown[]) => saveBillTemplate(...args),
    savePrintMode: (...args: unknown[]) => savePrintMode(...args),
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

let restoreCanvas: (() => void) | null = null

beforeEach(() => {
  const ctx = {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    textBaseline: '',
    textAlign: '',
    lineWidth: 1,
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    fillRect: vi.fn(),
    fillText: vi.fn(),
    setLineDash: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    measureText: (text: string) => ({ width: text.length * 7 }),
  }
  const getContextSpy = vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue(ctx as never)
  const toDataUrlSpy = vi
    .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    .mockReturnValue('data:image/png;base64,AAAA')
  restoreCanvas = () => {
    getContextSpy.mockRestore()
    toDataUrlSpy.mockRestore()
  }
})

afterEach(() => {
  cleanup()
  restoreCanvas?.()
  restoreCanvas = null
  delete window.NhuNgocHoAdmin
  window.localStorage.clear()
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
    saveBillTemplate.mockResolvedValue(undefined)
    savePrintMode.mockResolvedValue(undefined)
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

  it('trên trình duyệt/PWA có nút tải APK quản trị trong Cấu hình', async () => {
    fetchShopSettings.mockResolvedValue(makeSettings())
    renderSettings()
    // Mục "Ứng dụng Android" mặc định thu gọn — bấm mở trước.
    const toggle = await screen.findByRole('button', { name: /Ứng dụng Android/ })
    fireEvent.click(toggle)
    const link = await screen.findByRole('link', { name: 'Tải APK quản trị' })
    expect(link).toHaveAttribute('href', '/admin-app/nhungocho-admin.apk')
    expect(link).toHaveAttribute('download')
  })

  it('trong APK có công tắc thông báo native và nút mở cài đặt thông báo', async () => {
    fetchShopSettings.mockResolvedValue(makeSettings())
    const setNotificationsEnabled = vi
      .fn()
      .mockImplementation((value: boolean) => JSON.stringify({ ok: true, enabled: value }))
    const openNotificationSettings = vi.fn().mockReturnValue('{"ok":true}')
    window.NhuNgocHoAdmin = {
      getAppInfo: () => '{"versionCode":5,"versionName":"1.0.4","platform":"android"}',
      getNotificationsEnabled: () => '{"ok":true,"enabled":false}',
      setNotificationsEnabled,
      openNotificationSettings,
    }
    renderSettings()
    // Mục "Thông báo đẩy (admin)" mặc định thu gọn — bấm mở trước.
    const pushToggle = await screen.findByRole('button', { name: /Thông báo đẩy/ })
    fireEvent.click(pushToggle)
    const checkbox = await screen.findByRole('checkbox', { name: /Thông báo đơn mới/ })
    expect(checkbox).not.toBeChecked()
    fireEvent.click(checkbox)
    await waitFor(() => expect(setNotificationsEnabled).toHaveBeenCalledWith(true))
    expect(checkbox).toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: 'Mở cài đặt thông báo' }))
    expect(openNotificationSettings).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('link', { name: 'Tải APK quản trị' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Ứng dụng Android/ }))
    expect(screen.getByRole('button', { name: 'Kiểm tra cập nhật' })).toBeTruthy()
    expect(screen.queryByRole('checkbox', { name: /Tự động in trong Aiyin/ })).toBeNull()
  })

  it('hình thức in mặc định thủ công; chọn tự động lưu DB, chọn app lưu localStorage', async () => {
    fetchShopSettings.mockResolvedValue(makeSettings())
    renderSettings()
    // Mục "Hình thức in hoá đơn" mặc định thu gọn — bấm mở trước.
    const printToggle = await screen.findByRole('button', { name: /Hình thức in hoá đơn/ })
    fireEvent.click(printToggle)
    await screen.findByText('Hình thức in hoá đơn')
    const manual = screen.getByRole('radio', { name: /Thủ công/ })
    const auto = screen.getByRole('radio', { name: /Tự động/ })
    expect(manual).toBeChecked()
    expect(auto).not.toBeChecked()
    expect(screen.queryByRole('radio', { name: 'FlashLabel Pro' })).toBeNull()

    fireEvent.click(auto)
    await waitFor(() => expect(savePrintMode).toHaveBeenCalledWith('auto'))
    expect(screen.getByRole('radio', { name: 'Aiyin' })).toBeChecked()
    const flash = screen.getByRole('radio', { name: 'FlashLabel Pro' })
    fireEvent.click(flash)
    expect(flash).toBeChecked()
    expect(window.localStorage.getItem('nhungocho.printApp.v1')).toBe('flashlabel')
    fireEvent.click(screen.getByRole('radio', { name: 'HerePrint' }))
    expect(window.localStorage.getItem('nhungocho.printApp.v1')).toBe('hereprint')
    expect(screen.getByText(/HerePrint bắt buộc kết nối máy in.*vẫn mở qua bảng chia sẻ/)).toBeInTheDocument()

    fireEvent.click(manual)
    await waitFor(() => expect(savePrintMode).toHaveBeenLastCalledWith('manual'))
  })

  it('đọc print_mode auto từ DB và app đã chọn từ localStorage', async () => {
    window.localStorage.setItem('nhungocho.printApp.v1', 'hereprint')
    fetchShopSettings.mockResolvedValue([
      ...makeSettings(),
      { key: 'print_mode', value: 'auto', description: '' } as unknown as SettingRow,
    ])
    renderSettings()
    // Mục "Hình thức in hoá đơn" mặc định thu gọn — bấm mở trước.
    const printToggle = await screen.findByRole('button', { name: /Hình thức in hoá đơn/ })
    fireEvent.click(printToggle)
    const auto = await screen.findByRole('radio', { name: /Tự động/ })
    expect(auto).toBeChecked()
    expect(screen.getByRole('radio', { name: 'HerePrint' })).toBeChecked()
  })
})

describe('A08Settings — mẫu hoá đơn (FR-51, D-67)', () => {
  const BILL_ROW = {
    key: 'bill_template',
    value: {
      shopName: 'Quán Giả',
      shopAddress: '1 Đường Giả',
      shopPhone: '',
      footer: 'Hẹn gặp lại',
      size: 'medium',
      sections: ['header', 'order', 'customer', 'items', 'totals', 'payment', 'note', 'footer'],
    },
    description: '',
  } as unknown as SettingRow

  it('hiện mẫu đã lưu; sửa thông tin, kích thước, thứ tự khối rồi lưu', async () => {
    fetchShopSettings.mockResolvedValue([...makeSettings(), BILL_ROW])
    renderSettings()

    // Mục "Mẫu hoá đơn" mặc định thu gọn — bấm mở trước.
    const billToggle = await screen.findByRole('button', { name: /Mẫu hoá đơn/ })
    fireEvent.click(billToggle)

    expect(await screen.findByLabelText('Tên quán')).toHaveValue('Quán Giả')
    expect(screen.getByLabelText('Địa chỉ quán')).toHaveValue('1 Đường Giả')
    expect(screen.getByRole('button', { name: 'Vừa' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByAltText('Xem trước hoá đơn')).toBeTruthy()
    expect(screen.getByText('Đơn giả · Vừa')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Kéo để đổi thứ tự: Thông tin quán' })).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Tên quán'), { target: { value: 'Quán Mới' } })
    fireEvent.change(screen.getByLabelText('SĐT quán'), { target: { value: '0900 000 000' } })
    fireEvent.change(screen.getByLabelText('Lời cảm ơn'), { target: { value: 'Cảm ơn nhiều' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lớn' }))
    expect(screen.getByRole('button', { name: 'Lớn' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Đơn giả · Lớn')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Đưa Thông tin quán xuống' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu mẫu hoá đơn' }))

    await waitFor(() => expect(saveBillTemplate).toHaveBeenCalledTimes(1))
    expect(saveBillTemplate).toHaveBeenCalledWith(
      expect.objectContaining({
        shopName: 'Quán Mới',
        shopAddress: '1 Đường Giả',
        shopPhone: '0900 000 000',
        footer: 'Cảm ơn nhiều',
        size: 'large',
      }),
    )
    const saved = saveBillTemplate.mock.calls[0]?.[0] as { sections: string[] }
    expect(saved.sections.slice(0, 2)).toEqual(['order', 'header'])
    await waitFor(() => expect(screen.getByText('Đã lưu mẫu hoá đơn.')).toBeTruthy())
  })

  it('không liệt kê bill_template trong Khoá khác trong DB', async () => {
    const other = { key: 'khoa_la', value: { a: 1 }, description: '' } as unknown as SettingRow
    fetchShopSettings.mockResolvedValue([...makeSettings(), BILL_ROW, other])
    renderSettings()

    expect(await screen.findByText('Khoá khác trong DB')).toBeTruthy()
    expect(screen.getByText('khoa_la')).toBeTruthy()
    expect(screen.queryByText('bill_template')).toBeNull()
  })
})
