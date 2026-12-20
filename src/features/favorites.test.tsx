import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useFavorites } from './favorites'

const getCurrentCustomer = vi.fn()
const fetchFavorites = vi.fn()
const addFavorite = vi.fn()
const removeFavorite = vi.fn()
const notifySuccess = vi.fn()
const notifyInfo = vi.fn()
const notifyError = vi.fn()

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/data/customerAuth', () => ({
  getCurrentCustomer: (...args: unknown[]) => getCurrentCustomer(...args),
}))
vi.mock('@/data/customerActivity', () => ({
  fetchFavorites: (...args: unknown[]) => fetchFavorites(...args),
  addFavorite: (...args: unknown[]) => addFavorite(...args),
  removeFavorite: (...args: unknown[]) => removeFavorite(...args),
}))
vi.mock('@/lib/notify', () => ({
  notifySuccess: (...args: unknown[]) => notifySuccess(...args),
  notifyInfo: (...args: unknown[]) => notifyInfo(...args),
  notifyError: (...args: unknown[]) => notifyError(...args),
}))

function Harness() {
  const { mode, isFavorite, toggleFavorite } = useFavorites()
  const location = useLocation()
  return (
    <>
      <span data-testid="mode">{mode}</span>
      <span data-testid="is-fav">{String(isFavorite(1))}</span>
      <span data-testid="path">{location.pathname + location.search}</span>
      <button type="button" onClick={() => void toggleFavorite(1)}>
        Yêu thích
      </button>
    </>
  )
}

function renderHarness(entry = '/menu?cat=2') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Harness />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  fetchFavorites.mockResolvedValue([])
  addFavorite.mockResolvedValue(undefined)
  removeFavorite.mockResolvedValue(undefined)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('useFavorites', () => {
  it('khách chưa đăng nhập phải được mời đăng nhập, không báo đã thêm', async () => {
    getCurrentCustomer.mockResolvedValue(null)
    renderHarness()

    await waitFor(() => expect(screen.getByTestId('mode')).toHaveTextContent('guest'))
    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích' }))

    expect(notifyInfo).toHaveBeenCalledWith('Đăng nhập để lưu món yêu thích nhé.')
    expect(notifySuccess).not.toHaveBeenCalled()
    expect(addFavorite).not.toHaveBeenCalled()
    expect(screen.getByTestId('is-fav')).toHaveTextContent('false')
    expect(screen.getByTestId('path')).toHaveTextContent(
      '/login?returnTo=%2Fmenu%3Fcat%3D2',
    )
  })

  it('khách đã đăng nhập lưu yêu thích vào tài khoản', async () => {
    getCurrentCustomer.mockResolvedValue({ id: 1, account_status: 'verified' })
    renderHarness()

    await waitFor(() => expect(screen.getByTestId('mode')).toHaveTextContent('account'))
    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích' }))

    await waitFor(() => expect(addFavorite).toHaveBeenCalledWith(1))
    expect(notifySuccess).toHaveBeenCalledWith('Đã thêm vào yêu thích.')
    expect(notifyInfo).not.toHaveBeenCalled()
    expect(screen.getByTestId('is-fav')).toHaveTextContent('true')
  })
})
