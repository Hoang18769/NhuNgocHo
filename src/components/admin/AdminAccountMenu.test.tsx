import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AdminAccountMenu } from './AdminAccountMenu'

afterEach(cleanup)

describe('AdminAccountMenu (A-01)', () => {
  it('mặc định đóng: chỉ có icon, không có Đăng xuất', () => {
    render(<AdminAccountMenu displayName="Chủ quán" onSignOut={vi.fn()} />)

    const trigger = screen.getByRole('button', { name: 'Tài khoản quản trị' })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('Đăng xuất')).toBeNull()
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('bấm icon mở menu có tên và Đăng xuất, KHÔNG điều hướng', () => {
    render(<AdminAccountMenu displayName="Chủ quán" onSignOut={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Tài khoản quản trị' }))

    expect(screen.getByRole('menu')).toBeTruthy()
    expect(screen.getByText('Chủ quán')).toBeTruthy()
    expect(screen.getByText('Đăng xuất')).toBeTruthy()
    // Không có liên kết nào trỏ tới /admin/login trong menu.
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('bấm Đăng xuất gọi onSignOut đúng một lần và đóng menu', () => {
    const onSignOut = vi.fn()
    render(<AdminAccountMenu displayName="Chủ quán" onSignOut={onSignOut} />)

    fireEvent.click(screen.getByRole('button', { name: 'Tài khoản quản trị' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Đăng xuất' }))

    expect(onSignOut).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('Escape đóng menu và trả focus về nút', () => {
    render(<AdminAccountMenu displayName="Chủ quán" onSignOut={vi.fn()} />)

    const trigger = screen.getByRole('button', { name: 'Tài khoản quản trị' })
    fireEvent.click(trigger)
    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('không có display_name thì hiện nhãn mặc định', () => {
    render(<AdminAccountMenu displayName={null} onSignOut={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Tài khoản quản trị' }))

    expect(screen.getByText('Quản trị viên')).toBeTruthy()
  })

  it('bàn phím: mở menu tự focus mục đầu, mũi tên giữ focus, Tab đóng menu', () => {
    render(<AdminAccountMenu displayName="Chủ quán" onSignOut={vi.fn()} />)

    const trigger = screen.getByRole('button', { name: 'Tài khoản quản trị' })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    const item = screen.getByRole('menuitem', { name: /Đăng xuất/ })
    expect(document.activeElement).toBe(item)

    fireEvent.keyDown(document, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(item)
    fireEvent.keyDown(document, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(item)
    fireEvent.keyDown(document, { key: 'Home' })
    expect(document.activeElement).toBe(item)
    fireEvent.keyDown(document, { key: 'End' })
    expect(document.activeElement).toBe(item)

    fireEvent.keyDown(document, { key: 'Tab' })
    expect(screen.queryByRole('menu')).toBeNull()
  })
})
