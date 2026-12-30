import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { A16OrderEntry } from './A16OrderEntry'
import type { AdminMenuData, Product, VariantChoice, VariantGroup } from '@/data/menuAdmin'
import type { AdminCreateOrderInput, CreatedOrder } from '@/data/orderEntry'
import { ORDER_ENTRY_DRAFT_KEY } from '@/features/admin/orderEntryDraft'

vi.mock('@/components/admin/AdminPageHeader', () => ({
  AdminPageHeader: () => null,
}))

const fetchAdminMenu = vi.fn()
const createAdminOrder = vi.fn()
const fetchQuickOrderItems = vi.fn()
const addQuickOrderItem = vi.fn()
const removeQuickOrderItem = vi.fn()
const fetchOrder = vi.fn()
const printOrderBill = vi.fn()
const notifyError = vi.fn()
const notifyOrderSaved = vi.fn()

vi.mock('@/data/menuAdmin', () => ({
  fetchAdminMenu: (...args: unknown[]) => fetchAdminMenu(...args),
}))

vi.mock('@/data/orderEntry', () => ({
  createAdminOrder: (...args: unknown[]) => createAdminOrder(...args),
}))

vi.mock('@/data/orders', () => ({
  fetchOrder: (...args: unknown[]) => fetchOrder(...args),
}))

vi.mock('@/data/settings', () => ({
  fetchBillTemplate: () =>
    Promise.resolve({
      shopName: 'Như Ngọc Hồ',
      shopAddress: '',
      shopPhone: '',
      footer: 'Cảm ơn quý khách!',
      size: 'medium',
      sections: ['header', 'order', 'customer', 'items', 'totals', 'payment', 'note', 'footer'],
    }),
}))

vi.mock('@/features/admin/billShare', () => ({
  printOrderBill: (...args: unknown[]) => printOrderBill(...args),
}))

vi.mock('@/data/quickOrderItems', () => ({
  fetchQuickOrderItems: (...args: unknown[]) => fetchQuickOrderItems(...args),
  addQuickOrderItem: (...args: unknown[]) => addQuickOrderItem(...args),
  removeQuickOrderItem: (...args: unknown[]) => removeQuickOrderItem(...args),
}))

vi.mock('@/lib/notify', () => ({
  notifyError: (...args: unknown[]) => notifyError(...args),
  notifyOrderSaved: (...args: unknown[]) => notifyOrderSaved(...args),
}))

function product(
  partial: Partial<Product> & Pick<Product, 'id' | 'name' | 'base_price'>,
): Product {
  return {
    category_id: 1,
    created_at: '2026-12-26T00:00:00Z',
    description: null,
    image_url: null,
    is_active: true,
    is_available: true,
    is_featured: false,
    sort_order: 0,
    unit: 'phần',
    updated_at: '2026-12-26T00:00:00Z',
    ...partial,
  }
}

function group(
  partial: Partial<VariantGroup> & Pick<VariantGroup, 'id' | 'name'>,
): VariantGroup {
  return {
    category_id: null,
    product_id: null,
    min_select: 1,
    max_select: 1,
    sort_order: 0,
    ...partial,
  }
}

function choice(
  partial: Partial<VariantChoice> & Pick<VariantChoice, 'id' | 'group_id' | 'name'>,
): VariantChoice {
  return {
    is_available: true,
    is_default: false,
    price_delta: 0,
    sort_order: 0,
    ...partial,
  }
}

const MENU: AdminMenuData = {
  categories: [],
  products: [
    product({
      id: 1,
      name: 'Cơm gà Hải Nam',
      description: 'Cơm gà xé sốt tiêu',
      base_price: 45000,
    }),
    product({
      id: 2,
      name: 'Trà đào cam sả',
      description: 'Trà trái cây mát lạnh',
      base_price: 35000,
    }),
    product({
      id: 3,
      name: 'Mì cay',
      description: 'Mì cay Hàn Quốc',
      base_price: 50000,
      is_available: false,
    }),
    product({ id: 4, name: 'Trứng ốp la', base_price: 10000, category_id: 2 }),
    product({
      id: 5,
      name: 'Xúc xích',
      base_price: 15000,
      category_id: 2,
      is_active: false,
    }),
    product({ id: 6, name: 'Gà rán', description: 'Gà rán giòn', base_price: 40000 }),
  ],
  variantGroups: [
    group({ id: 1, name: 'Size', product_id: 1, min_select: 1, max_select: 1, sort_order: 0 }),
    group({ id: 3, name: 'Chế biến', product_id: 1, min_select: 1, max_select: 1, sort_order: 1 }),
    group({ id: 2, name: 'Đá', category_id: 1, min_select: 0, max_select: 2, sort_order: 2 }),
    group({ id: 4, name: 'Chế biến', category_id: 1, min_select: 1, max_select: 1, sort_order: 1 }),
    group({ id: 5, name: 'Vị', product_id: 6, min_select: 2, max_select: 2, sort_order: 0 }),
  ],
  variantChoices: [
    choice({ id: 1, group_id: 1, name: 'S', is_default: true, sort_order: 0 }),
    choice({ id: 2, group_id: 1, name: 'M', price_delta: 20000, sort_order: 1 }),
    choice({ id: 6, group_id: 3, name: 'Thường', is_default: true }),
    choice({ id: 3, group_id: 2, name: 'Ít đá', sort_order: 0 }),
    choice({ id: 4, group_id: 2, name: 'Không đá', sort_order: 1 }),
    choice({ id: 5, group_id: 2, name: 'Nhiều đá', price_delta: 5000, sort_order: 2 }),
    choice({ id: 7, group_id: 4, name: 'Chiên', price_delta: 5000, is_default: true }),
    choice({ id: 8, group_id: 4, name: 'Hấp', is_available: false }),
    choice({ id: 9, group_id: 5, name: 'Vị cay', is_default: true }),
    choice({ id: 10, group_id: 5, name: 'Vị ngọt', is_default: true }),
    choice({ id: 11, group_id: 5, name: 'Vị chua' }),
  ],
  toppingSuggestions: [
    { product_id: 1, topping_id: 4, sort_order: 0 },
    { product_id: 1, topping_id: 5, sort_order: 1 },
    { product_id: 2, topping_id: 4, sort_order: 0 },
  ],
  templates: [],
  templateChoices: [],
}

function renderScreen() {
  return render(
    <MemoryRouter initialEntries={['/admin/order-entry']}>
      <Routes>
        <Route path="/admin/order-entry" element={<A16OrderEntry />} />
        <Route path="/admin/orders/:id" element={<div>Trang chi tiết đơn</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

async function searchInput() {
  return screen.findByRole('combobox', { name: 'Thêm món' })
}

async function addProduct(query: string, name: RegExp) {
  const search = await searchInput()
  fireEvent.change(search, { target: { value: query } })
  const option = await screen.findByRole('option', { name })
  fireEvent.click(option)
  await waitFor(() => expect(search).toHaveValue(''))
  return search
}

function lineTotal(article: HTMLElement): string {
  return article.querySelector('.admin-order-entry__line-foot strong')?.textContent ?? ''
}

function expandLine(name: string, index = 0) {
  fireEvent.click(screen.getAllByRole('button', { name: `Mở tuỳ chọn ${name}` })[index]!)
}

function summaryTotal(): string {
  return document.querySelector('.admin-order-entry__summary-total strong')?.textContent ?? ''
}

function bannerText(): string {
  return screen.getByRole('status').textContent ?? ''
}

beforeEach(() => {
  localStorage.clear()
  fetchAdminMenu.mockResolvedValue(MENU)
  fetchQuickOrderItems.mockResolvedValue([])
  addQuickOrderItem.mockResolvedValue(undefined)
  removeQuickOrderItem.mockResolvedValue(undefined)
  fetchOrder.mockResolvedValue({
    id: 90,
    code: '2612-020',
    printed_at: null,
    items: [],
    adjustments: [],
  })
  printOrderBill.mockResolvedValue({ outcome: 'shared', printedAt: '2026-12-30T03:00:00Z' })
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  // resetAllMocks (không chỉ clear) để bỏ giá trị *Once còn sót của test trước.
  vi.resetAllMocks()
})

describe('A16OrderEntry — tìm và thêm món (FR-50)', () => {
  it('gợi ý món không dấu, thêm bằng Enter, chọn sẵn mặc định và chỉ topping đang bán', async () => {
    renderScreen()
    const search = await searchInput()
    expect(search).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Lưu & hoàn tất' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Lưu vào hàng đợi' })).toBeDisabled()

    fireEvent.change(search, { target: { value: 'com ga' } })
    const options = await screen.findAllByRole('option')
    expect(options).toHaveLength(1)
    expect(options[0]).toHaveTextContent('Cơm gà Hải Nam')
    expect(options[0]).toHaveTextContent('45k')

    fireEvent.keyDown(search, { key: 'Enter' })

    expect(await screen.findByText('Cơm gà Hải Nam')).toBeTruthy()
    expect(search).toHaveValue('')
    expect(search).toHaveFocus()

    // D-65: chọn món từ tìm kiếm thì dòng mở rộng ngay để chọn tuỳ chọn.
    const line = screen.getByRole('article', { name: 'Dòng Cơm gà Hải Nam' })
    expect(line.className).toContain('admin-order-entry__line--expanded')
    expect(screen.getByRole('button', { name: /^S$/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /^M\+/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(screen.getByRole('button', { name: 'Thường' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    // Nhóm riêng “Chế biến” thay cho nhóm chung nên không hiện “Chiên”.
    expect(screen.queryByRole('button', { name: /^Chiên/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Trứng ốp la/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    // Topping “Xúc xích” đang ẩn nên không gợi ý.
    expect(screen.queryByRole('button', { name: /Xúc xích/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Lưu & hoàn tất' })).toBeEnabled()

    // Bấm “Xong” thu gọn lại: tên + giá đơn vị k + lựa chọn đã chọn, ẩn chip.
    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn Cơm gà Hải Nam' }))
    expect(line.className).toContain('admin-order-entry__line--collapsed')
    expect(line).toHaveTextContent('45k')
    expect(line).toHaveTextContent('S · Thường')
    expect(screen.queryByRole('button', { name: /^M\+/ })).toBeNull()
  })

  it('điều hướng gợi ý bằng mũi tên, Enter, Escape và báo khi không có món khớp', async () => {
    renderScreen()
    const search = await searchInput()
    fireEvent.change(search, { target: { value: 'a' } })
    const options = await screen.findAllByRole('option')
    expect(options.length).toBeGreaterThan(1)
    expect(options[0]).toHaveAttribute('aria-selected', 'true')

    fireEvent.keyDown(search, { key: 'ArrowDown' })
    expect(options[1]).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(search, { key: 'ArrowUp' })
    expect(options[0]).toHaveAttribute('aria-selected', 'true')

    fireEvent.keyDown(search, { key: 'Escape' })
    expect(screen.queryByRole('option')).toBeNull()
    expect(search).toHaveValue('')

    fireEvent.change(search, { target: { value: 'zzz' } })
    expect(await screen.findByText(/Không có món khớp/)).toBeTruthy()
  })
})

describe('A16OrderEntry — lưu đơn (FR-50, BR-61…BR-63)', () => {
  it('“Lưu & hoàn tất” gửi complete + paid, phụ thu âm, reset form và mở được đơn mới', async () => {
    const created: CreatedOrder = {
      orderId: 77,
      publicId: '00000000-0000-0000-0000-000000000077',
      code: '2612-007',
      status: 'completed',
      total: 135000,
    }
    createAdminOrder.mockResolvedValueOnce(created)
    renderScreen()

    await addProduct('com ga', /Cơm gà Hải Nam/)
    fireEvent.click(screen.getByRole('button', { name: /^M\+/ }))
    fireEvent.click(screen.getByRole('button', { name: /Trứng ốp la/ }))
    fireEvent.change(screen.getByLabelText('Ghi chú món Cơm gà Hải Nam'), {
      target: { value: 'ít cay' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Tăng Cơm gà Hải Nam' }))
    fireEvent.change(screen.getByLabelText('Tên / bàn'), {
      target: { value: 'Bàn 5' },
    })
    const noteInput = screen.getByLabelText('Ghi chú đơn')
    expect(noteInput).toHaveAttribute('rows', '1')
    fireEvent.change(noteInput, { target: { value: 'gói mang về' } })
    fireEvent.click(screen.getByRole('button', { name: '+ Thêm khoản' }))
    fireEvent.change(screen.getByLabelText('Số tiền khoản 1'), { target: { value: '-5000' } })
    fireEvent.change(screen.getByLabelText('Nhãn khoản 1'), { target: { value: 'giảm giá' } })
    expect(screen.queryByRole('button', { name: /Cộng khoản|Trừ khoản/ })).toBeNull()
    // Tiền mặt → MoMo (1 lần bấm); nút xoay vòng 3 trạng thái.
    const payButton = screen.getByRole('button', { name: 'Hình thức thanh toán: Tiền mặt' })
    fireEvent.click(payButton)
    expect(screen.getByRole('button', { name: 'Hình thức thanh toán: MoMo' })).toBeTruthy()

    // (45.000 + 20.000) × 2 + 10.000 topping − 5.000 phụ thu = 135.000đ
    expect(summaryTotal()).toBe('135.000đ')

    fireEvent.click(screen.getByRole('button', { name: 'Lưu & hoàn tất' }))
    await waitFor(() => expect(createAdminOrder).toHaveBeenCalledTimes(1))
    expect(createAdminOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [
          {
            product_id: 1,
            qty: 2,
            note: 'ít cay',
            choice_ids: [6, 2],
            toppings: [{ product_id: 4, qty: 1 }],
          },
        ],
        note: 'gói mang về',
        contact_name: 'Bàn 5',
        adjustments: [{ label: 'giảm giá', amount: -5000 }],
        payment_method: 'momo',
        paid: true,
        complete: true,
        idempotency_key: expect.stringMatching(/^admin:/),
      }),
    )

    await waitFor(() => expect(bannerText()).toContain('Đơn vừa lưu: #2612-007'))
    expect(bannerText()).toContain('Đã hoàn tất · 135.000đ')
    expect(screen.getByRole('link', { name: 'Mở đơn #2612-007' })).toHaveAttribute(
      'href',
      '/admin/orders/77',
    )
    expect(notifyOrderSaved).toHaveBeenCalledWith('Đã lưu đơn #2612-007', expect.any(Function))

    // Form trống lại, mặc định tiền mặt + đã thu, focus về ô tìm món.
    const search = screen.getByRole('combobox', { name: 'Thêm món' })
    expect(search).toHaveValue('')
    expect(search).toHaveFocus()
    expect(screen.queryByLabelText('Ghi chú món Cơm gà Hải Nam')).toBeNull()
    expect(screen.getByText(/Chưa có món/)).toBeTruthy()
    expect(screen.getByLabelText('Tên / bàn')).toHaveValue('')
    expect(screen.getByLabelText('Ghi chú đơn')).toHaveValue('')
    // D-65: phụ thu mặc định trống, sau lưu không còn dòng khoản nào.
    expect(document.querySelectorAll('.admin-order-entry__adjustment-row')).toHaveLength(0)
    expect(screen.queryByLabelText('Số tiền khoản 1')).toBeNull()
    expect(screen.queryByLabelText('Nhãn khoản 1')).toBeNull()
    expect(localStorage.getItem(ORDER_ENTRY_DRAFT_KEY)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '+ Thêm khoản' }))
    expect(screen.getByLabelText('Số tiền khoản 1')).toHaveValue('')
    expect(screen.getByLabelText('Nhãn khoản 1')).toHaveValue('')
    expect(screen.queryByLabelText('Số tiền khoản 2')).toBeNull()
    expect(screen.getByLabelText('Đã thu tiền')).toBeChecked()
    expect(
      screen.getByRole('button', { name: 'Hình thức thanh toán: Tiền mặt' }),
    ).toBeTruthy()

    const openOrder = notifyOrderSaved.mock.calls[0]?.[1] as () => void
    act(() => openOrder())
    expect(await screen.findByText('Trang chi tiết đơn')).toBeTruthy()
  })

  it('“Lưu vào hàng đợi” gửi complete=false và giữ trạng thái chưa thu khi bỏ chọn', async () => {
    createAdminOrder.mockResolvedValueOnce({
      orderId: 78,
      publicId: '00000000-0000-0000-0000-000000000078',
      code: '2612-008',
      status: 'new',
      total: 40000,
    })
    renderScreen()

    await addProduct('tra dao', /Trà đào cam sả/)
    // Món không có nhóm riêng dùng nhóm chung “Chế biến” (mặc định Chiên +5.000).
    expect(screen.getByRole('button', { name: /^Chiên/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(summaryTotal()).toBe('40.000đ')
    // Bấm Xong thu gọn: tóm tắt vẫn hiện lựa chọn mặc định đã chọn.
    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn Trà đào cam sả' }))
    expect(screen.getByRole('article', { name: 'Dòng Trà đào cam sả' })).toHaveTextContent(
      'Chiên',
    )

    fireEvent.click(screen.getByLabelText('Đã thu tiền'))
    expect(screen.getByLabelText('Đã thu tiền')).not.toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu vào hàng đợi' }))

    await waitFor(() => expect(createAdminOrder).toHaveBeenCalledTimes(1))
    expect(createAdminOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [{ product_id: 2, qty: 1, choice_ids: [7] }],
        note: null,
        contact_name: null,
        adjustments: [],
        payment_method: 'cash',
        paid: false,
        complete: false,
        idempotency_key: expect.stringMatching(/^admin:/),
      }),
    )
    await waitFor(() => expect(bannerText()).toContain('Đơn vừa lưu: #2612-008'))
    expect(bannerText()).toContain('Trong hàng đợi · 40.000đ')
  })

  it('chống bấm đúp, lỗi giữ nguyên dữ liệu và thử lại dùng cùng khoá idempotency', async () => {
    let rejectFirst!: (error: unknown) => void
    const pending = new Promise<CreatedOrder>((_, reject) => {
      rejectFirst = reject
    })
    createAdminOrder.mockReturnValueOnce(pending)
    renderScreen()

    await addProduct('com ga', /Cơm gà Hải Nam/)
    fireEvent.change(screen.getByLabelText('Ghi chú đơn'), {
      target: { value: 'giữ lại' },
    })
    const save = screen.getByRole('button', { name: 'Lưu & hoàn tất' })
    fireEvent.click(save)
    fireEvent.click(save)
    expect(createAdminOrder).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Đang lưu…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Lưu vào hàng đợi' })).toBeDisabled()

    rejectFirst(new Error('ITEM_UNAVAILABLE'))
    expect(await screen.findByText(/Có món vừa hết/)).toBeTruthy()
    expect(screen.getByText('Cơm gà Hải Nam')).toBeTruthy()
    expect(screen.getByLabelText('Ghi chú đơn')).toHaveValue('giữ lại')
    expect(notifyError).toHaveBeenCalledWith(expect.stringMatching(/Có món vừa hết/))
    expect(screen.queryByText(/Đơn vừa lưu/)).toBeNull()
    const firstCall = createAdminOrder.mock.calls[0]?.[0] as AdminCreateOrderInput

    createAdminOrder.mockResolvedValueOnce({
      orderId: 79,
      publicId: '00000000-0000-0000-0000-000000000079',
      code: '2612-009',
      status: 'completed',
      total: 45000,
    })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu & hoàn tất' }))
    await waitFor(() => expect(createAdminOrder).toHaveBeenCalledTimes(2))
    const secondCall = createAdminOrder.mock.calls[1]?.[0] as AdminCreateOrderInput
    expect(secondCall.idempotency_key).toBe(firstCall.idempotency_key)
    await waitFor(() => expect(bannerText()).toContain('Đơn vừa lưu: #2612-009'))
  })

  it('nút thanh toán xoay vòng Tiền mặt → MoMo → Chuyển khoản và lưu được transfer', async () => {
    createAdminOrder.mockResolvedValueOnce({
      orderId: 81,
      publicId: '00000000-0000-0000-0000-000000000081',
      code: '2612-011',
      status: 'completed',
      total: 45000,
    })
    renderScreen()
    await addProduct('com ga', /Cơm gà Hải Nam/)

    const pay = () => screen.getByRole('button', { name: /Hình thức thanh toán:/ })
    expect(pay()).toHaveTextContent('Tiền mặt')
    fireEvent.click(pay())
    expect(pay()).toHaveTextContent('MoMo')
    expect(pay()).toHaveAccessibleName('Hình thức thanh toán: MoMo')
    fireEvent.click(pay())
    expect(pay()).toHaveTextContent('Chuyển khoản')
    expect(pay()).toHaveAccessibleName('Hình thức thanh toán: Chuyển khoản')
    fireEvent.click(pay())
    expect(pay()).toHaveTextContent('Tiền mặt')
    fireEvent.click(pay())
    fireEvent.click(pay())
    expect(pay()).toHaveTextContent('Chuyển khoản')

    fireEvent.click(screen.getByRole('button', { name: 'Lưu & hoàn tất' }))
    await waitFor(() => expect(createAdminOrder).toHaveBeenCalledTimes(1))
    expect(createAdminOrder).toHaveBeenCalledWith(
      expect.objectContaining({ payment_method: 'transfer' }),
    )
    await waitFor(() => expect(bannerText()).toContain('Đơn vừa lưu: #2612-011'))
    expect(pay()).toHaveTextContent('Tiền mặt')
  })
})

describe('A16OrderEntry — kiểm tra trước khi lưu (BR-63, AC-30)', () => {
  it('khoá lưu khi thiếu lựa chọn bắt buộc, phụ thu thiếu nhãn hoặc tổng âm', async () => {
    renderScreen()
    await addProduct('ga ran', /Gà rán/)

    const required = screen.getByRole('button', { name: 'Vị cay' })
    expect(required).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(required)
    expect(screen.getByText(/Chọn ít nhất 2 Vị cho Gà rán/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Lưu & hoàn tất' })).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Vị cay' }))
    expect(screen.queryByText(/Chọn ít nhất 2 Vị/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Lưu & hoàn tất' })).toBeEnabled()

    fireEvent.click(screen.getByRole('button', { name: '+ Thêm khoản' }))
    fireEvent.change(screen.getByLabelText('Số tiền khoản 1'), { target: { value: '20000' } })
    expect(screen.getByText(/Nhập nhãn ngắn cho khoản phụ thu/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Lưu & hoàn tất' })).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Nhãn khoản 1'), { target: { value: 'thêm phô mai' } })
    expect(screen.queryByText(/Nhập nhãn ngắn cho khoản phụ thu/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Lưu & hoàn tất' })).toBeEnabled()
    // 40.000 + “Chế biến/Chiên” mặc định 5.000 + phụ thu 20.000 = 65.000đ.
    expect(summaryTotal()).toBe('65.000đ')

    fireEvent.change(screen.getByLabelText('Số tiền khoản 1'), { target: { value: 'abc' } })
    expect(screen.getByText(/Số tiền phụ thu không hợp lệ/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Lưu vào hàng đợi' })).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Số tiền khoản 1'), { target: { value: '-999999' } })
    expect(screen.getByText(/Tổng đơn không được âm/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Lưu & hoàn tất' })).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Số tiền khoản 1'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Nhãn khoản 1'), { target: { value: '' } })
    expect(screen.queryByText(/Tổng đơn không được âm/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Lưu & hoàn tất' })).toBeEnabled()
  })

  it('nhiều dòng phụ thu: thêm/xoá, số âm/dương, thiếu nhãn khoá lưu và gửi đủ mảng khi lưu', async () => {
    createAdminOrder.mockResolvedValueOnce({
      orderId: 80,
      publicId: '00000000-0000-0000-0000-000000000080',
      code: '2612-010',
      status: 'completed',
      total: 50000,
    })
    renderScreen()
    await addProduct('com ga', /Cơm gà Hải Nam/)
    // D-65: ban đầu chưa có dòng phụ thu nào; bấm “+ Thêm khoản” mới hiện khoản 1.
    expect(document.querySelectorAll('.admin-order-entry__adjustment-row')).toHaveLength(0)
    expect(screen.queryByLabelText('Số tiền khoản 1')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '+ Thêm khoản' }))
    fireEvent.change(screen.getByLabelText('Số tiền khoản 1'), { target: { value: '-5000' } })
    fireEvent.change(screen.getByLabelText('Nhãn khoản 1'), { target: { value: 'giảm giá' } })

    fireEvent.click(screen.getByRole('button', { name: '+ Thêm khoản' }))
    fireEvent.change(screen.getByLabelText('Số tiền khoản 2'), { target: { value: '10000' } })
    fireEvent.change(screen.getByLabelText('Nhãn khoản 2'), { target: { value: 'thêm trà' } })
    // 45.000 − 5.000 + 10.000 = 50.000đ
    expect(summaryTotal()).toBe('50.000đ')
    expect(screen.getByText('giảm giá')).toBeTruthy()
    expect(screen.getByText('thêm trà')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '+ Thêm khoản' }))
    fireEvent.change(screen.getByLabelText('Số tiền khoản 3'), { target: { value: '999' } })
    fireEvent.change(screen.getByLabelText('Nhãn khoản 3'), { target: { value: 'khoản tạm' } })
    expect(summaryTotal()).toBe('50.999đ')
    fireEvent.click(screen.getByRole('button', { name: 'Xoá khoản 3' }))
    expect(summaryTotal()).toBe('50.000đ')

    fireEvent.change(screen.getByLabelText('Nhãn khoản 2'), { target: { value: '' } })
    expect(screen.getByText(/Nhập nhãn ngắn cho khoản phụ thu/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Lưu & hoàn tất' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Nhãn khoản 2'), { target: { value: 'thêm trà' } })

    fireEvent.click(screen.getByRole('button', { name: 'Lưu & hoàn tất' }))
    await waitFor(() => expect(createAdminOrder).toHaveBeenCalledTimes(1))
    expect(createAdminOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        adjustments: [
          { label: 'giảm giá', amount: -5000 },
          { label: 'thêm trà', amount: 10000 },
        ],
      }),
    )
    await waitFor(() => expect(bannerText()).toContain('Đơn vừa lưu: #2612-010'))
    expect(document.querySelectorAll('.admin-order-entry__adjustment-row')).toHaveLength(0)
    expect(screen.queryByLabelText('Số tiền khoản 1')).toBeNull()
    expect(screen.queryByLabelText('Nhãn khoản 1')).toBeNull()
    expect(screen.queryByLabelText('Số tiền khoản 2')).toBeNull()
  })

  it('đổi số lượng, xoá dòng cập nhật tổng và khoá lưu khi đơn trống', async () => {
    renderScreen()
    await addProduct('com ga', /Cơm gà Hải Nam/)
    const line = screen.getByRole('article', { name: 'Dòng Cơm gà Hải Nam' })
    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn Cơm gà Hải Nam' }))
    // Thu gọn vẫn đổi số lượng được; thành tiền xem khi mở rộng.
    expect(line).toHaveTextContent('45k')
    expect(line).toHaveTextContent('S · Thường')

    fireEvent.click(screen.getByRole('button', { name: 'Giảm Cơm gà Hải Nam' }))
    expect(screen.getByRole('button', { name: 'Giảm Cơm gà Hải Nam' })).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Tăng Cơm gà Hải Nam' }))
    expect(screen.getByRole('button', { name: 'Giảm Cơm gà Hải Nam' })).toBeEnabled()
    expect(summaryTotal()).toBe('90.000đ')
    expandLine('Cơm gà Hải Nam')
    expect(lineTotal(line)).toBe('90.000đ')

    // Dòng đã có ghi chú khác mặc định nên thêm món lại tạo dòng mới qty 1;
    // dòng mới thêm từ tìm kiếm mở rộng, dòng cũ tự thu gọn.
    fireEvent.change(screen.getByLabelText('Ghi chú món Cơm gà Hải Nam'), {
      target: { value: 'ít cay' },
    })
    await addProduct('com ga', /Cơm gà Hải Nam/)
    const lines = screen.getAllByRole('article', { name: 'Dòng Cơm gà Hải Nam' })
    expect(lines).toHaveLength(2)
    expect(lines[0]).toHaveTextContent('ít cay')
    expect(lines[1]).not.toHaveTextContent('ít cay')
    expect(lines[1]!.className).toContain('admin-order-entry__line--expanded')
    expect(lineTotal(lines[1]!)).toBe('45.000đ')
    expect(summaryTotal()).toBe('135.000đ')

    fireEvent.click(screen.getAllByRole('button', { name: 'Xoá Cơm gà Hải Nam' })[0]!)
    expect(screen.getAllByRole('article', { name: 'Dòng Cơm gà Hải Nam' })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Xoá Cơm gà Hải Nam' }))
    expect(screen.queryByRole('article', { name: 'Dòng Cơm gà Hải Nam' })).toBeNull()
    expect(screen.getByText(/Chưa có món/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Lưu & hoàn tất' })).toBeDisabled()
    expect(localStorage.getItem(ORDER_ENTRY_DRAFT_KEY)).toBeNull()
  })

  it('đổi lựa chọn/topping cập nhật thành tiền ngay và tóm tắt khi thu gọn', async () => {
    renderScreen()
    await addProduct('com ga', /Cơm gà Hải Nam/)
    const line = screen.getByRole('article', { name: 'Dòng Cơm gà Hải Nam' })
    expect(lineTotal(line)).toBe('45.000đ')

    fireEvent.click(screen.getByRole('button', { name: /^M\+/ }))
    expect(lineTotal(line)).toBe('65.000đ')
    fireEvent.click(screen.getByRole('button', { name: /Trứng ốp la/ }))
    expect(lineTotal(line)).toBe('75.000đ')
    expect(summaryTotal()).toBe('75.000đ')
    expect(screen.getByRole('button', { name: /Trứng ốp la/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    fireEvent.click(screen.getByRole('button', { name: /Trứng ốp la/ }))
    expect(lineTotal(line)).toBe('65.000đ')

    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn Cơm gà Hải Nam' }))
    expect(line).toHaveTextContent('65k')
    expect(line).toHaveTextContent('M · Thường')
    expect(line).not.toHaveTextContent('S · Thường')
    expect(screen.queryByRole('button', { name: /^M\+/ })).toBeNull()
  })
})

describe('A16OrderEntry — dòng thu gọn/mở rộng (A-16 mobile)', () => {
  it('thêm từ tìm kiếm thì mở rộng; bấm tên món hoặc Xong thì thu gọn; gõ tìm món khác cũng thu gọn', async () => {
    renderScreen()
    const search = await addProduct('com ga', /Cơm gà Hải Nam/)
    const line = screen.getByRole('article', { name: 'Dòng Cơm gà Hải Nam' })
    expect(line.className).toContain('admin-order-entry__line--expanded')
    expect(screen.getByRole('button', { name: /^M\+/ })).toBeTruthy()

    // Bấm vào tên món đang mở rộng thì thu gọn: tên + giá đơn vị k + option đã chọn.
    fireEvent.click(
      screen.getByRole('button', { name: 'Thu gọn tuỳ chọn Cơm gà Hải Nam' }),
    )
    expect(line.className).toContain('admin-order-entry__line--collapsed')
    expect(line).toHaveTextContent('Cơm gà Hải Nam')
    expect(line).toHaveTextContent('45k')
    expect(line).toHaveTextContent('S · Thường')
    // Không hiện lựa chọn chưa chọn và không render chip chưa cần.
    expect(line).not.toHaveTextContent('+20k')
    expect(screen.queryByRole('button', { name: /^M\+/ })).toBeNull()
    expect(screen.queryByLabelText('Ghi chú món Cơm gà Hải Nam')).toBeNull()
    expect(line.querySelector('.admin-order-entry__line-foot')).toBeNull()
    // Stepper số lượng vẫn ở dạng thu gọn.
    expect(screen.getByRole('button', { name: 'Tăng Cơm gà Hải Nam' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Xoá Cơm gà Hải Nam' })).toBeTruthy()

    // Bấm vào tên món đang thu gọn thì mở rộng lại.
    fireEvent.click(
      screen.getByRole('button', { name: 'Mở tuỳ chọn Cơm gà Hải Nam' }),
    )
    expect(line.className).toContain('admin-order-entry__line--expanded')
    expect(screen.getByRole('button', { name: /^M\+/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(screen.getByLabelText('Ghi chú món Cơm gà Hải Nam')).toBeTruthy()
    expect(lineTotal(line)).toBe('45.000đ')

    // Gõ tìm món khác thì dòng đang mở tự thu gọn.
    fireEvent.change(search, { target: { value: 'tra' } })
    expect(line.className).toContain('admin-order-entry__line--collapsed')
    expect(screen.queryByLabelText('Ghi chú món Cơm gà Hải Nam')).toBeNull()

    // Chọn món thứ hai từ tìm kiếm: món mới mở rộng, món cũ vẫn thu gọn.
    fireEvent.click(await screen.findByRole('option', { name: /Trà đào cam sả/ }))
    await waitFor(() => expect(search).toHaveValue(''))
    expect(
      screen.getByRole('article', { name: 'Dòng Cơm gà Hải Nam' }).className,
    ).toContain('admin-order-entry__line--collapsed')
    expect(
      screen.getByRole('article', { name: 'Dòng Trà đào cam sả' }).className,
    ).toContain('admin-order-entry__line--expanded')

    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn Trà đào cam sả' }))
    expect(
      screen.getByRole('article', { name: 'Dòng Trà đào cam sả' }).className,
    ).toContain('admin-order-entry__line--collapsed')
  })

  it('tóm tắt chỉ gồm lựa chọn/topping/ghi chú đã chọn; đổi số lượng ngay khi thu gọn', async () => {
    renderScreen()
    await addProduct('com ga', /Cơm gà Hải Nam/)
    const line = screen.getByRole('article', { name: 'Dòng Cơm gà Hải Nam' })
    fireEvent.click(screen.getByRole('button', { name: /^M\+/ }))
    fireEvent.click(screen.getByRole('button', { name: /Trứng ốp la/ }))
    fireEvent.change(screen.getByLabelText('Ghi chú món Cơm gà Hải Nam'), {
      target: { value: 'ít cay' },
    })
    // (45.000 + 20.000) + 10.000 topping = 75.000đ
    expect(lineTotal(line)).toBe('75.000đ')

    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn Cơm gà Hải Nam' }))
    expect(line).toHaveTextContent('65k')
    expect(line).toHaveTextContent('M · Thường · +Trứng ốp la · ít cay')
    expect(line).not.toHaveTextContent('S · Thường')

    // 65.000 × 2 + 10.000 topping = 140.000đ
    fireEvent.click(screen.getByRole('button', { name: 'Tăng Cơm gà Hải Nam' }))
    expect(summaryTotal()).toBe('140.000đ')
  })

  it('chỉ một dòng mở rộng; thêm mới hoặc mở dòng khác tự thu gọn dòng cũ', async () => {
    renderScreen()
    await addProduct('com ga', /Cơm gà Hải Nam/)
    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn Cơm gà Hải Nam' }))
    expect(
      screen.getByRole('article', { name: 'Dòng Cơm gà Hải Nam' }).className,
    ).toContain('admin-order-entry__line--collapsed')

    await addProduct('tra dao', /Trà đào cam sả/)
    expect(
      screen.getByRole('article', { name: 'Dòng Cơm gà Hải Nam' }).className,
    ).toContain('admin-order-entry__line--collapsed')
    expect(
      screen.getByRole('article', { name: 'Dòng Trà đào cam sả' }).className,
    ).toContain('admin-order-entry__line--expanded')
    expect(screen.queryByRole('button', { name: 'Thu gọn Cơm gà Hải Nam' })).toBeNull()
    // Mỗi dòng mở rộng có 2 nút thu gọn: tên món (“Thu gọn tuỳ chọn …”) + “Xong”.
    expect(screen.getAllByRole('button', { name: /^Thu gọn (?!tuỳ chọn)/ })).toHaveLength(1)

    expandLine('Cơm gà Hải Nam')
    expect(
      screen.getByRole('article', { name: 'Dòng Cơm gà Hải Nam' }).className,
    ).toContain('admin-order-entry__line--expanded')
    expect(
      screen.getByRole('article', { name: 'Dòng Trà đào cam sả' }).className,
    ).toContain('admin-order-entry__line--collapsed')
    expect(screen.getAllByRole('button', { name: /^Thu gọn (?!tuỳ chọn)/ })).toHaveLength(1)
  })
})

describe('A16OrderEntry — hàng Món nhanh (D-58, D-65)', () => {
  it('hàng Món nhanh mặc định thu gọn; bấm tiêu đề mở/thu hint ngắn', async () => {
    renderScreen()
    await searchInput()
    const toggle = await screen.findByRole('button', { name: 'Món nhanh' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Chưa ghim món nào')).toBeNull()

    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Chưa ghim món nào')).toBeTruthy()

    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Chưa ghim món nào')).toBeNull()
  })

  it('bấm món ghim thêm vào đơn 1 chạm (dòng thu gọn), không focus lại ô tìm, bỏ món hết hàng', async () => {
    fetchQuickOrderItems.mockResolvedValueOnce([1, 3, 2])
    renderScreen()
    const search = await searchInput()
    // D-65: hàng Món nhanh mặc định thu gọn, phải bấm tiêu đề mới thấy nút món.
    expect(
      screen.queryByRole('button', { name: 'Thêm nhanh Cơm gà Hải Nam' }),
    ).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: 'Món nhanh' }))
    const quickButton = await screen.findByRole('button', {
      name: 'Thêm nhanh Cơm gà Hải Nam',
    })
    expect(quickButton).toHaveTextContent('45k')
    expect(screen.queryByRole('button', { name: 'Thêm nhanh Mì cay' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Thêm nhanh Trà đào cam sả' })).toHaveTextContent(
      '35k',
    )

    search.blur()
    expect(search).not.toHaveFocus()
    fireEvent.click(quickButton)
    const line = await screen.findByRole('article', { name: 'Dòng Cơm gà Hải Nam' })
    expect(line.className).toContain('admin-order-entry__line--collapsed')
    expect(search).not.toHaveFocus()
    expect(summaryTotal()).toBe('45.000đ')
  })

  it('modal chọn món nhanh tìm món, ghim/bỏ ghim và lưu vào bảng', async () => {
    fetchQuickOrderItems.mockResolvedValueOnce([1])
    renderScreen()
    await searchInput()
    expect(
      screen.queryByRole('button', { name: 'Thêm nhanh Cơm gà Hải Nam' }),
    ).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: 'Món nhanh' }))
    await screen.findByRole('button', { name: 'Thêm nhanh Cơm gà Hải Nam' })

    fireEvent.click(screen.getByRole('button', { name: 'Chọn món nhanh' }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: /Cơm gà Hải Nam/ })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: /Trà đào cam sả/ })).not.toBeChecked()
    expect(screen.queryByRole('checkbox', { name: /Mì cay/ })).toBeNull()

    fireEvent.change(screen.getByLabelText('Tìm món'), { target: { value: 'tra dao' } })
    expect(screen.queryByRole('checkbox', { name: /Cơm gà Hải Nam/ })).toBeNull()
    fireEvent.click(screen.getByRole('checkbox', { name: /Trà đào cam sả/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    await waitFor(() => expect(addQuickOrderItem).toHaveBeenCalledWith(2))
    expect(removeQuickOrderItem).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('button', { name: 'Thêm nhanh Trà đào cam sả' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Thêm nhanh Cơm gà Hải Nam' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Chọn món nhanh' }))
    expect(await screen.findByRole('checkbox', { name: /Cơm gà Hải Nam/ })).toBeChecked()
    fireEvent.click(screen.getByRole('checkbox', { name: /Cơm gà Hải Nam/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    await waitFor(() => expect(removeQuickOrderItem).toHaveBeenCalledWith(1))
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Thêm nhanh Cơm gà Hải Nam' }),
      ).toBeNull(),
    )
    expect(screen.getByRole('button', { name: 'Thêm nhanh Trà đào cam sả' })).toBeTruthy()
  })

  it('lỗi tải món nhanh không chặn màn bấm đơn', async () => {
    fetchQuickOrderItems.mockRejectedValueOnce(new Error('Failed to fetch'))
    renderScreen()
    await addProduct('com ga', /Cơm gà Hải Nam/)
    expect(await screen.findByText(/Không tải được món nhanh/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Lưu & hoàn tất' })).toBeEnabled()
  })
})

describe('A16OrderEntry — đơn nháp & mặc định mới (D-65)', () => {
  it('phụ thu/giảm giá mặc định trống, bấm + Thêm khoản mới hiện dòng và xoá được', async () => {
    renderScreen()
    await searchInput()
    expect(document.querySelectorAll('.admin-order-entry__adjustment-row')).toHaveLength(0)
    expect(screen.queryByLabelText('Số tiền khoản 1')).toBeNull()
    expect(screen.queryByLabelText('Nhãn khoản 1')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '+ Thêm khoản' }))
    expect(document.querySelectorAll('.admin-order-entry__adjustment-row')).toHaveLength(1)
    expect(screen.getByLabelText('Số tiền khoản 1')).toHaveValue('')
    expect(screen.getByLabelText('Nhãn khoản 1')).toHaveValue('')

    fireEvent.click(screen.getByRole('button', { name: 'Xoá khoản 1' }))
    expect(document.querySelectorAll('.admin-order-entry__adjustment-row')).toHaveLength(0)
    expect(screen.queryByLabelText('Số tiền khoản 1')).toBeNull()
  })

  it('đổi route rồi quay lại hiện nhắc đơn nháp; Tiếp tục khôi phục đủ dữ liệu, lưu xong xoá nháp', async () => {
    createAdminOrder.mockResolvedValueOnce({
      orderId: 90,
      publicId: '00000000-0000-0000-0000-000000000090',
      code: '2612-020',
      status: 'completed',
      total: 60000,
    })
    const first = renderScreen()
    await addProduct('com ga', /Cơm gà Hải Nam/)
    fireEvent.click(screen.getByRole('button', { name: /^M\+/ }))
    fireEvent.change(screen.getByLabelText('Ghi chú món Cơm gà Hải Nam'), {
      target: { value: 'ít cay' },
    })
    fireEvent.change(screen.getByLabelText('Tên / bàn'), { target: { value: 'Bàn 5' } })
    fireEvent.change(screen.getByLabelText('Ghi chú đơn'), { target: { value: 'mang về' } })
    fireEvent.click(screen.getByRole('button', { name: '+ Thêm khoản' }))
    fireEvent.change(screen.getByLabelText('Số tiền khoản 1'), { target: { value: '-5000' } })
    fireEvent.change(screen.getByLabelText('Nhãn khoản 1'), { target: { value: 'giảm giá' } })
    fireEvent.click(screen.getByRole('button', { name: 'Hình thức thanh toán: Tiền mặt' }))
    expect(screen.getByRole('button', { name: 'Hình thức thanh toán: MoMo' })).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Đã thu tiền'))
    expect(localStorage.getItem(ORDER_ENTRY_DRAFT_KEY)).not.toBeNull()
    first.unmount()

    // Quay lại màn (như đổi route): thấy lời nhắc, chưa render form.
    const second = renderScreen()
    expect(await screen.findByText('Có đơn nháp chưa hoàn thành')).toBeTruthy()
    expect(screen.getByText('Đơn nháp có 1 món chưa lưu.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Tiếp tục' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Đơn mới' })).toBeTruthy()
    expect(screen.queryByRole('combobox', { name: 'Thêm món' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    const search = await searchInput()
    expect(search).toHaveValue('')
    const line = screen.getByRole('article', { name: 'Dòng Cơm gà Hải Nam' })
    expect(line.className).toContain('admin-order-entry__line--collapsed')
    expect(line).toHaveTextContent('M · Thường · ít cay')
    expect(line).toHaveTextContent('65k')
    expect(screen.getByLabelText('Tên / bàn')).toHaveValue('Bàn 5')
    expect(screen.getByLabelText('Ghi chú đơn')).toHaveValue('mang về')
    expect(screen.getByLabelText('Số tiền khoản 1')).toHaveValue('-5000')
    expect(screen.getByLabelText('Nhãn khoản 1')).toHaveValue('giảm giá')
    expect(screen.getByRole('button', { name: 'Hình thức thanh toán: MoMo' })).toBeTruthy()
    expect(screen.getByLabelText('Đã thu tiền')).not.toBeChecked()
    // 65.000 − 5.000 = 60.000đ
    expect(summaryTotal()).toBe('60.000đ')

    expandLine('Cơm gà Hải Nam')
    expect(screen.getByRole('button', { name: /^M\+/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Ghi chú món Cơm gà Hải Nam')).toHaveValue('ít cay')
    fireEvent.click(screen.getByRole('button', { name: '+ Thêm khoản' }))
    expect(screen.getByLabelText('Số tiền khoản 2')).toHaveValue('')

    fireEvent.click(screen.getByRole('button', { name: 'Lưu & hoàn tất' }))
    await waitFor(() => expect(createAdminOrder).toHaveBeenCalledTimes(1))
    expect(createAdminOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [
          {
            product_id: 1,
            qty: 1,
            note: 'ít cay',
            choice_ids: [6, 2],
          },
        ],
        note: 'mang về',
        contact_name: 'Bàn 5',
        adjustments: [{ label: 'giảm giá', amount: -5000 }],
        payment_method: 'momo',
        paid: false,
        complete: true,
      }),
    )
    await waitFor(() => expect(bannerText()).toContain('Đơn vừa lưu: #2612-020'))
    expect(localStorage.getItem(ORDER_ENTRY_DRAFT_KEY)).toBeNull()
    second.unmount()
  })

  it('sau khi lưu tải chi tiết đơn, bấm In bill gọi chia sẻ và hiện Đã in', async () => {
    createAdminOrder.mockResolvedValueOnce({
      orderId: 93,
      publicId: '00000000-0000-0000-0000-000000000093',
      code: '2612-093',
      status: 'completed',
      total: 45000,
    })
    fetchOrder.mockResolvedValueOnce({
      id: 93,
      code: '2612-093',
      printed_at: null,
      items: [],
      adjustments: [],
    })
    printOrderBill.mockResolvedValueOnce({ outcome: 'shared', printedAt: '2026-12-30T03:00:00Z' })

    renderScreen()
    await addProduct('com ga', /Cơm gà Hải Nam/)
    fireEvent.click(screen.getByRole('button', { name: 'Lưu & hoàn tất' }))

    const printButton = await screen.findByRole('button', { name: 'In bill' })
    await waitFor(() => expect(printButton).toBeEnabled())
    expect(fetchOrder).toHaveBeenCalledWith(93)
    expect(screen.queryByText('Đã in')).toBeNull()

    fireEvent.click(printButton)
    await waitFor(() => expect(printOrderBill).toHaveBeenCalledTimes(1))
    expect(printOrderBill.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({ id: 93, code: '2612-093' }),
    )
    expect(await screen.findByText('Đã in')).toBeTruthy()
  })

  it('lỗi tải chi tiết đơn vừa lưu thì cho tải lại để in, không chặn đơn', async () => {
    createAdminOrder.mockResolvedValueOnce({
      orderId: 94,
      publicId: '00000000-0000-0000-0000-000000000094',
      code: '2612-094',
      status: 'completed',
      total: 45000,
    })
    fetchOrder.mockRejectedValueOnce(new Error('Failed to fetch'))
    fetchOrder.mockResolvedValueOnce({
      id: 94,
      code: '2612-094',
      printed_at: null,
      items: [],
      adjustments: [],
    })

    renderScreen()
    await addProduct('com ga', /Cơm gà Hải Nam/)
    fireEvent.click(screen.getByRole('button', { name: 'Lưu & hoàn tất' }))

    fireEvent.click(await screen.findByRole('button', { name: 'Tải lại đơn để in' }))
    const printButton = await screen.findByRole('button', { name: 'In bill' })
    await waitFor(() => expect(printButton).toBeEnabled())
    expect(fetchOrder).toHaveBeenCalledTimes(2)
  })

  it('“Đơn mới” xoá nháp đang lưu; chưa chọn gì thì lời nhắc vẫn còn khi vào lại', async () => {
    const first = renderScreen()
    await addProduct('com ga', /Cơm gà Hải Nam/)
    expect(localStorage.getItem(ORDER_ENTRY_DRAFT_KEY)).not.toBeNull()
    first.unmount()

    const second = renderScreen()
    expect(await screen.findByText('Có đơn nháp chưa hoàn thành')).toBeTruthy()
    second.unmount()

    // Chưa chọn Tiếp tục/Đơn mới thì không tự xoá nháp.
    renderScreen()
    expect(await screen.findByText('Có đơn nháp chưa hoàn thành')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Đơn mới' }))

    const search = await searchInput()
    expect(search).toHaveValue('')
    expect(screen.getByText(/Chưa có món/)).toBeTruthy()
    expect(screen.getByLabelText('Tên / bàn')).toHaveValue('')
    expect(screen.getByLabelText('Ghi chú đơn')).toHaveValue('')
    expect(document.querySelectorAll('.admin-order-entry__adjustment-row')).toHaveLength(0)
    expect(localStorage.getItem(ORDER_ENTRY_DRAFT_KEY)).toBeNull()

    cleanup()
    renderScreen()
    await searchInput()
    await waitFor(() =>
      expect(screen.queryByText('Có đơn nháp chưa hoàn thành')).toBeNull(),
    )
  })
})

describe('A16OrderEntry — trạng thái màn (quy tắc #9)', () => {
  it('lỗi tải menu có nút Thử lại và tải lại được', async () => {
    fetchAdminMenu.mockRejectedValueOnce(new Error('Failed to fetch'))
    renderScreen()
    expect(await screen.findByText(/Mất kết nối mạng/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await searchInput()).toBeTruthy()
  })

  it('menu không có món đang bán thì hiện trạng thái rỗng', async () => {
    fetchAdminMenu.mockResolvedValueOnce({ ...MENU, products: [] })
    renderScreen()
    expect(await screen.findByText('Chưa có món nào đang bán')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Lưu & hoàn tất' })).toBeNull()
  })
})
