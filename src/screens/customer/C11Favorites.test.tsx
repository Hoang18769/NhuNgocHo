import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { C11Favorites } from './C11Favorites'
import type { FavoriteProduct } from '@/data/customerActivity'

const fetchFavorites = vi.fn()

vi.mock('@/data/customerAuth', () => ({
  getCurrentCustomer: vi.fn().mockResolvedValue({
    id: 1,
    phone: '0900000000',
    display_name: 'Khách thử',
    account_status: 'verified',
  }),
}))

vi.mock('@/data/customerActivity', async () => {
  const actual = await vi.importActual<typeof import('@/data/customerActivity')>(
    '@/data/customerActivity',
  )
  return {
    ...actual,
    fetchFavorites: (...args: unknown[]) => fetchFavorites(...args),
    removeFavorite: vi.fn().mockResolvedValue(undefined),
  }
})

vi.mock('@/features/favorites', () => ({
  subscribeFavorites: () => () => {},
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const FAVORITE: FavoriteProduct = {
  id: 1,
  name: 'Kimbap xúc xích',
  unit: 'phần',
  basePrice: 25000,
  imageUrl: 'https://example.test/kimbap-xuc-xich.png',
  categoryName: 'Kimbap',
  isAvailable: true,
}

function renderScreen() {
  return render(
    <MemoryRouter>
      <C11Favorites />
    </MemoryRouter>,
  )
}

describe('C11Favorites — ảnh món yêu thích', () => {
  it('hiện ảnh món và mở được chi tiết từ ảnh', async () => {
    fetchFavorites.mockResolvedValue([FAVORITE])

    renderScreen()

    const image = await screen.findByRole('img', { name: 'Kimbap xúc xích' })
    expect(image.getAttribute('src')).toBe(FAVORITE.imageUrl)
    expect(image.getAttribute('loading')).toBe('lazy')
    expect(screen.getByRole('link', { name: 'Kimbap xúc xích' }).getAttribute('href')).toBe(
      '/menu/1',
    )
  })

  it('giữ biểu tượng thay thế khi món chưa có ảnh', async () => {
    fetchFavorites.mockResolvedValue([{ ...FAVORITE, imageUrl: null }])

    renderScreen()

    expect(await screen.findByText('Kimbap xúc xích')).toBeTruthy()
    expect(screen.queryByRole('img')).toBeNull()
  })
})
