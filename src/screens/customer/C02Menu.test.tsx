import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MenuData, Product } from '@/data/menu'
import { C02Menu } from './C02Menu'

const fetchMenuData = vi.fn<() => Promise<MenuData>>()

vi.mock('@/data/menu', () => ({
  fetchMenuData: () => fetchMenuData(),
  variantGroupsForProduct: () => [],
}))
vi.mock('@/features/cart', () => ({
  useCart: () => ({ addLine: vi.fn() }),
}))
vi.mock('@/features/favorites', () => ({
  useFavorites: () => ({ isFavorite: () => false, toggleFavorite: vi.fn() }),
}))
vi.mock('@/features/MenuItemSheet', () => ({
  MenuItemSheet: () => null,
}))

function product(id: number, name: string): Product {
  return {
    id,
    category_id: 1,
    name,
    description: '',
    base_price: 40000,
    unit: 'tô',
    image_url: null,
    is_featured: false,
    is_available: true,
    is_active: true,
    sort_order: id,
  } as Product
}

const MENU: MenuData = {
  categories: [
    {
      id: 1,
      name: 'Món nước',
      kind: 'normal',
      sort_order: 1,
      is_active: true,
    } as MenuData['categories'][number],
  ],
  products: [product(1, 'Mì cay Hàn Quốc'), product(2, 'Tương ớt đặc biệt')],
  variantGroups: [],
  variantChoices: [],
  toppingSuggestions: [],
}

function LocationProbe() {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <span data-testid="loc">{location.search}</span>
      <button
        type="button"
        onClick={() => navigate(`/menu?q=${encodeURIComponent('tương')}`)}
      >
        Đổi URL ngoài
      </button>
    </>
  )
}

function renderMenu(entry = '/menu') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <C02Menu />
      <LocationProbe />
    </MemoryRouter>,
  )
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('C02Menu — ô tìm món (bộ gõ tiếng Việt)', () => {
  it('giữ nguyên chữ đang ghép IME, không đẩy URL khi đang gõ và chỉ cập nhật URL sau khi ghép xong', async () => {
    fetchMenuData.mockResolvedValue(MENU)
    renderMenu()
    const input = (await screen.findByLabelText(
      'Tìm món trên toàn menu',
    )) as HTMLInputElement

    fireEvent.compositionStart(input)
    fireEvent.change(input, { target: { value: 'mi' } })
    fireEvent.change(input, { target: { value: 'mì' } })

    expect(input.value).toBe('mì')
    expect(screen.getByTestId('loc').textContent).toBe('')
    expect(screen.getByText('1 kết quả')).toBeInTheDocument()

    await new Promise((resolve) => setTimeout(resolve, 260))
    expect(screen.getByTestId('loc').textContent).toBe('')

    fireEvent.compositionEnd(input, { data: 'mì', target: { value: 'mì' } })
    await waitFor(() =>
      expect(decodeURIComponent(screen.getByTestId('loc').textContent ?? '')).toBe(
        '?q=mì',
      ),
    )
    expect(input.value).toBe('mì')
  })

  it('gõ thường cập nhật ô tìm ngay, nút xoá xoá cả URL và giữ từ khoá đúng', async () => {
    fetchMenuData.mockResolvedValue(MENU)
    renderMenu()
    const input = (await screen.findByLabelText(
      'Tìm món trên toàn menu',
    )) as HTMLInputElement

    fireEvent.change(input, { target: { value: 'tương' } })
    expect(input.value).toBe('tương')
    expect(screen.getByText('1 kết quả')).toBeInTheDocument()
    await waitFor(() =>
      expect(decodeURIComponent(screen.getByTestId('loc').textContent ?? '')).toBe(
        '?q=tương',
      ),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Xóa từ khóa tìm kiếm' }))
    expect(input.value).toBe('')
    expect(screen.getByTestId('loc').textContent).toBe('')
    expect(screen.getByText('Mì cay Hàn Quốc')).toBeInTheDocument()
    expect(screen.getByText('Tương ớt đặc biệt')).toBeInTheDocument()
  })

  it('mở link có ?q= điền sẵn ô tìm và đổi URL từ ngoài thì đồng bộ lại ô tìm', async () => {
    fetchMenuData.mockResolvedValue(MENU)
    renderMenu(`/menu?q=${encodeURIComponent('mì')}`)
    const input = (await screen.findByLabelText(
      'Tìm món trên toàn menu',
    )) as HTMLInputElement
    expect(input.value).toBe('mì')
    expect(screen.getByText('1 kết quả')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Đổi URL ngoài' }))
    await waitFor(() => expect(input.value).toBe('tương'))
    expect(screen.getByText('1 kết quả')).toBeInTheDocument()
  })
})
