import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { A01Login } from './A01Login'

const getCurrentAdmin = vi.fn()
const signInAdmin = vi.fn()

vi.mock('@/data/auth', () => ({
  getCurrentAdmin: (...args: unknown[]) => getCurrentAdmin(...args),
  signInAdmin: (...args: unknown[]) => signInAdmin(...args),
}))

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/admin/login']}>
      <Routes>
        <Route path="/admin/login" element={<A01Login />} />
        <Route path="/admin" element={<div>admin-home</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('A01Login — Q-38 B (redirect khi đã đăng nhập)', () => {
  it('admin đã đăng nhập vào /admin/login thì tự chuyển về /admin', async () => {
    getCurrentAdmin.mockResolvedValue({ userId: 'u1', displayName: 'Quán' })
    renderLogin()

    expect(await screen.findByText('admin-home')).toBeTruthy()
    expect(screen.queryByLabelText('Email')).toBeNull()
    expect(getCurrentAdmin).toHaveBeenCalledTimes(1)
  })

  it('chưa đăng nhập thì hiện form đăng nhập', async () => {
    getCurrentAdmin.mockResolvedValue(null)
    renderLogin()

    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expect(screen.getByLabelText('Mật khẩu')).toBeTruthy()
    expect(screen.queryByText('admin-home')).toBeNull()
  })

  it('không kiểm được phiên thì vẫn hiện form để đăng nhập lại', async () => {
    getCurrentAdmin.mockRejectedValue(new Error('network'))
    renderLogin()

    expect(await screen.findByLabelText('Email')).toBeTruthy()
  })

  it('đăng nhập đúng thì chuyển về /admin', async () => {
    getCurrentAdmin.mockResolvedValue(null)
    signInAdmin.mockResolvedValue({ userId: 'u1', displayName: 'Quán' })
    renderLogin()

    fireEvent.change(await screen.findByLabelText('Email'), {
      target: { value: '  admin@nhungocho.local  ' },
    })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'Secret!2026' } })
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }))

    await waitFor(() => {
      expect(signInAdmin).toHaveBeenCalledWith('admin@nhungocho.local', 'Secret!2026')
    })
    expect(await screen.findByText('admin-home')).toBeTruthy()
  })

  it('đăng nhập sai thì hiện lỗi và ở lại trang đăng nhập', async () => {
    getCurrentAdmin.mockResolvedValue(null)
    signInAdmin.mockRejectedValue(new Error('Email hoặc mật khẩu không đúng.'))
    renderLogin()

    fireEvent.change(await screen.findByLabelText('Email'), {
      target: { value: 'admin@nhungocho.local' },
    })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'wrong' } })
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }))

    expect(await screen.findByText('Email hoặc mật khẩu không đúng.')).toBeTruthy()
    expect(screen.queryByText('admin-home')).toBeNull()
    expect(screen.getByLabelText('Email')).toBeTruthy()
  })
})
