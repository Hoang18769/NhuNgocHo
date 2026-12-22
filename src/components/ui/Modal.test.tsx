import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Modal } from './Modal'

afterEach(cleanup)

describe('Modal — bàn phím', () => {
  it('tự focus nút Huỷ khi mở và Escape gọi onCancel', () => {
    const onCancel = vi.fn()
    render(<Modal open title="Xoá?" onConfirm={vi.fn()} onCancel={onCancel} />)

    const cancel = screen.getByRole('button', { name: 'Huỷ' })
    expect(document.activeElement).toBe(cancel)

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('Tab và Shift+Tab quay vòng trong hộp thoại', () => {
    render(
      <Modal open title="Xoá?" confirmLabel="Xác nhận" onConfirm={vi.fn()} onCancel={vi.fn()} />,
    )

    const close = screen.getByRole('button', { name: 'Đóng' })
    const confirm = screen.getByRole('button', { name: 'Xác nhận' })

    confirm.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(close)

    close.focus()
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(confirm)
  })
})
