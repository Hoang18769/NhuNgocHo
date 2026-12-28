import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { C18ChangePin } from './C18ChangePin'

const getCurrentCustomer = vi.fn()
const changeCustomerPin = vi.fn()
const signOutCustomer = vi.fn()
const notifyError = vi.fn()
const notifySuccess = vi.fn()

vi.mock('@/data/customerAuth', () => ({
  getCurrentCustomer: (...args: unknown[]) => getCurrentCustomer(...args),
  changeCustomerPin: (...args: unknown[]) => changeCustomerPin(...args),
  signOutCustomer: (...args: unknown[]) => signOutCustomer(...args),
}))

vi.mock('@/lib/notify', () => ({
  notifyError: (...args: unknown[]) => notifyError(...args),
  notifySuccess: (...args: unknown[]) => notifySuccess(...args),
}))

type Entry = { pathname: string; state?: unknown; search?: string }

function renderChangePin(entry: Entry = { pathname: '/change-pin' }) {
  const initial = entry.search
    ? { pathname: entry.pathname, search: entry.search, state: entry.state }
    : { pathname: entry.pathname, state: entry.state }
  return render(
    <MemoryRouter initialEntries={[initial]}>
      <Routes>
        <Route path="/change-pin" element={<C18ChangePin />} />
        <Route path="/account" element={<div>account-page</div>} />
        <Route path="/checkout" element={<div>checkout-page</div>} />
        <Route path="/login" element={<div>login-page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

function fillPins(current: string, next: string, confirm: string) {
  fireEvent.change(screen.getByLabelText('Mã PIN hiện tại'), { target: { value: current } })
  fireEvent.change(screen.getByLabelText('Mã PIN mới'), { target: { value: next } })
  fireEvent.change(screen.getByLabelText('Nhập lại mã PIN mới'), { target: { value: confirm } })
}

beforeEach(() => {
  getCurrentCustomer.mockResolvedValue({
    id: 1,
    phone: '0900000000',
    display_name: 'Khách thử',
    must_change_pin: true,
  })
  changeCustomerPin.mockResolvedValue(undefined)
  signOutCustomer.mockResolvedValue(undefined)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('C18ChangePin — Q-36 A (buộc đổi PIN)', () => {
  it('khách còn must_change_pin thấy thông báo buộc đổi, đổi xong về /account', async () => {
    renderChangePin()

    expect(await screen.findByText('Đổi mã PIN để tiếp tục')).toBeTruthy()
    expect(screen.getByText(/cần đổi mã PIN tạm/)).toBeTruthy()

    fillPins('123456', '654321', '654321')
    fireEvent.click(screen.getByRole('button', { name: 'Đổi mã PIN' }))

    await waitFor(() => {
      expect(changeCustomerPin).toHaveBeenCalledWith('123456', '654321')
    })
    expect(await screen.findByText('account-page')).toBeTruthy()
    expect(notifySuccess).toHaveBeenCalled()
  })

  it('đổi xong quay lại đúng returnTo đã truyền từ trang đăng nhập', async () => {
    renderChangePin({ pathname: '/change-pin', state: { returnTo: '/checkout' } })

    await screen.findByText('Đổi mã PIN để tiếp tục')
    fillPins('123456', '654321', '654321')
    fireEvent.click(screen.getByRole('button', { name: 'Đổi mã PIN' }))

    expect(await screen.findByText('checkout-page')).toBeTruthy()
  })

  it('không nhận returnTo trỏ lại chính màn đổi PIN', async () => {
    renderChangePin({ pathname: '/change-pin', state: { returnTo: '/change-pin' } })

    await screen.findByText('Đổi mã PIN để tiếp tục')
    fillPins('123456', '654321', '654321')
    fireEvent.click(screen.getByRole('button', { name: 'Đổi mã PIN' }))

    expect(await screen.findByText('account-page')).toBeTruthy()
  })

  it('chặn khi nhập lại PIN không khớp', async () => {
    renderChangePin()
    await screen.findByText('Đổi mã PIN để tiếp tục')

    fillPins('123456', '654321', '654320')
    fireEvent.click(screen.getByRole('button', { name: 'Đổi mã PIN' }))

    expect(await screen.findByText('Hai mã PIN mới chưa trùng khớp.')).toBeTruthy()
    expect(changeCustomerPin).not.toHaveBeenCalled()
  })

  it('báo lỗi PIN_UNCHANGED từ server', async () => {
    changeCustomerPin.mockRejectedValue(new Error('PIN_UNCHANGED'))
    renderChangePin()
    await screen.findByText('Đổi mã PIN để tiếp tục')

    fillPins('123456', '654321', '654321')
    fireEvent.click(screen.getByRole('button', { name: 'Đổi mã PIN' }))

    expect(await screen.findByText('Mã PIN mới trùng mã PIN cũ.')).toBeTruthy()
    expect(notifyError).toHaveBeenCalledWith('Mã PIN mới trùng mã PIN cũ.')
    expect(screen.queryByText('account-page')).toBeNull()
  })

  it('khách đã đăng nhập (must_change_pin=false) vẫn tự đổi PIN được, không có thông báo buộc', async () => {
    getCurrentCustomer.mockResolvedValue({
      id: 1,
      phone: '0900000000',
      display_name: 'Khách thử',
      must_change_pin: false,
    })
    renderChangePin()

    expect(await screen.findByRole('heading', { name: 'Đổi mã PIN' })).toBeTruthy()
    expect(screen.queryByText(/cần đổi mã PIN tạm/)).toBeNull()
  })

  it('chưa đăng nhập thì chuyển sang /login kèm returnTo', async () => {
    getCurrentCustomer.mockResolvedValue(null)
    renderChangePin()

    expect(await screen.findByText('login-page')).toBeTruthy()
  })
})
