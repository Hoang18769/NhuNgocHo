import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { C08Login } from './C08Login'

const signInCustomer = vi.fn()
const registerCustomer = vi.fn()
const getCurrentCustomer = vi.fn()

vi.mock('@/data/customerAuth', () => ({
  signInCustomer: (...args: unknown[]) => signInCustomer(...args),
  registerCustomer: (...args: unknown[]) => registerCustomer(...args),
  getCurrentCustomer: (...args: unknown[]) => getCurrentCustomer(...args),
}))

vi.mock('@/lib/notify', () => ({ notifyError: vi.fn() }))

function renderLogin(path = '/login') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<C08Login />} />
        <Route path="/change-pin" element={<div>change-pin-page</div>} />
        <Route path="/account" element={<div>account-page</div>} />
        <Route path="/checkout" element={<div>checkout-page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

function submitLogin() {
  fireEvent.change(screen.getByPlaceholderText('09xx xxx xxx'), { target: { value: '0900000000' } })
  fireEvent.change(screen.getByPlaceholderText('••••••'), { target: { value: '123456' } })
  fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }))
}

beforeEach(() => {
  signInCustomer.mockResolvedValue(undefined)
  registerCustomer.mockResolvedValue(undefined)
  getCurrentCustomer.mockResolvedValue({ id: 1, must_change_pin: false })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('C08Login — Q-36 A (redirect buộc đổi PIN sau đăng nhập)', () => {
  it('must_change_pin=true thì chuyển sang màn đổi PIN thay vì /account', async () => {
    getCurrentCustomer.mockResolvedValue({ id: 1, must_change_pin: true })
    renderLogin()

    submitLogin()

    await waitFor(() => {
      expect(signInCustomer).toHaveBeenCalledWith('0900000000', '123456')
    })
    expect(await screen.findByText('change-pin-page')).toBeTruthy()
    expect(screen.queryByText('account-page')).toBeNull()
  })

  it('must_change_pin=false thì vào thẳng /account như cũ', async () => {
    renderLogin()

    submitLogin()

    expect(await screen.findByText('account-page')).toBeTruthy()
    expect(screen.queryByText('change-pin-page')).toBeNull()
  })

  it('có returnTo và must_change_pin=true vẫn ưu tiên sang màn đổi PIN', async () => {
    getCurrentCustomer.mockResolvedValue({ id: 1, must_change_pin: true })
    renderLogin('/login?returnTo=/checkout')

    submitLogin()

    expect(await screen.findByText('change-pin-page')).toBeTruthy()
    expect(screen.queryByText('checkout-page')).toBeNull()
  })
})
