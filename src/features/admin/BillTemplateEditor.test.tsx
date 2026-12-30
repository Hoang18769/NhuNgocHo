import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_BILL_TEMPLATE, nearestIndexByY, type BillTemplate } from '@/lib/billTemplate'
import { BillTemplateEditor } from './BillTemplateEditor'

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
  vi.clearAllMocks()
})

function Harness({ initial = DEFAULT_BILL_TEMPLATE }: { initial?: BillTemplate }) {
  const [template, setTemplate] = useState<BillTemplate>(initial)
  return <BillTemplateEditor value={template} onChange={setTemplate} />
}

function renderedOrder(): string[] {
  return Array.from(document.querySelectorAll<HTMLElement>('li[data-section-id]')).map(
    (item) => item.dataset.sectionId ?? '',
  )
}

describe('nearestIndexByY', () => {
  it('chọn mục có tâm gần con trỏ nhất', () => {
    const rects = [
      { top: 0, height: 50 },
      { top: 50, height: 50 },
      { top: 100, height: 50 },
    ]
    expect(nearestIndexByY(rects, 5)).toBe(0)
    expect(nearestIndexByY(rects, 49)).toBe(0)
    expect(nearestIndexByY(rects, 51)).toBe(1)
    expect(nearestIndexByY(rects, 126)).toBe(2)
  })
})

describe('BillTemplateEditor — mẫu hoá đơn trực quan (A-08)', () => {
  it('hiện ảnh xem trước thật, đánh số khối và đổi theo kích thước', () => {
    render(<Harness />)

    const image = screen.getByAltText('Xem trước hoá đơn')
    expect(image).toHaveAttribute('src', 'data:image/png;base64,AAAA')
    expect(screen.getByText('Đơn giả · Vừa')).toBeTruthy()
    expect(document.querySelectorAll('[data-preview-section]')).toHaveLength(8)
    expect(
      document.querySelector('[data-preview-section="header"] .admin-bill-template__marker-num')
        ?.textContent,
    ).toBe('1')

    fireEvent.click(screen.getByRole('button', { name: 'Lớn' }))
    expect(screen.getByText('Đơn giả · Lớn')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Tên quán'), { target: { value: 'Quán Mới' } })
    expect(screen.getByLabelText('Tên quán')).toHaveValue('Quán Mới')
    expect(image).toHaveAttribute('src', 'data:image/png;base64,AAAA')
  })

  it('kéo thả tay nắm để đổi thứ tự khối, xem trước đổi theo', () => {
    const originalRect = HTMLElement.prototype.getBoundingClientRect
    const rectSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        if (this.dataset.sectionId && this.parentElement) {
          const index = Array.from(this.parentElement.children).indexOf(this)
          const top = index * 60
          return {
            top,
            bottom: top + 56,
            height: 56,
            left: 0,
            right: 300,
            width: 300,
            x: 0,
            y: top,
            toJSON: () => ({}),
          } as DOMRect
        }
        return originalRect.call(this)
      })
    try {
      render(<Harness />)
      const handle = screen.getByRole('button', {
        name: 'Kéo để đổi thứ tự: Thông tin quán',
      })
      expect(renderedOrder().slice(0, 3)).toEqual(['header', 'order', 'customer'])

      fireEvent.pointerDown(handle, { pointerId: 1, button: 0, clientY: 10 })
      fireEvent.pointerMove(handle, { pointerId: 1, clientY: 150 })
      expect(renderedOrder().slice(0, 4)).toEqual(['order', 'customer', 'header', 'items'])
      expect(
        document.querySelector(
          '[data-preview-section="header"] .admin-bill-template__marker-num',
        )?.textContent,
      ).toBe('3')
      expect(screen.getByRole('status')).toHaveTextContent(
        'Thông tin quán đã chuyển tới vị trí 3 trên hoá đơn.',
      )
      const moved = document.querySelector<HTMLElement>('li[data-section-id="header"]')
      expect(moved?.classList.contains('is-dragging')).toBe(true)

      fireEvent.pointerUp(handle, { pointerId: 1 })
      expect(moved?.classList.contains('is-dragging')).toBe(false)
    } finally {
      rectSpy.mockRestore()
    }
  })

  it('ẩn/hiện từng khối bằng nút con mắt, ảnh xem trước bỏ marker khối ẩn', () => {
    render(<Harness />)
    expect(document.querySelectorAll('[data-preview-section]')).toHaveLength(8)

    fireEvent.click(screen.getByRole('button', { name: 'Ẩn Khách hàng và giao hàng' }))
    expect(
      document.querySelector<HTMLElement>('li[data-section-id="customer"]')?.classList.contains(
        'is-hidden',
      ),
    ).toBe(true)
    expect(document.querySelectorAll('[data-preview-section]')).toHaveLength(7)
    expect(document.querySelector('[data-preview-section="customer"]')).toBeNull()
    expect(screen.getByText('· Ẩn')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Hiện Khách hàng và giao hàng' }))
    expect(document.querySelectorAll('[data-preview-section]')).toHaveLength(8)
    expect(document.querySelector('[data-preview-section="customer"]')).toBeTruthy()
  })

  it('vẫn đổi thứ tự bằng nút lên/xuống và làm nổi khối đang chọn trong xem trước', () => {
    render(<Harness />)

    fireEvent.click(screen.getByRole('button', { name: 'Đưa Thông tin quán xuống' }))
    expect(renderedOrder().slice(0, 2)).toEqual(['order', 'header'])

    const handle = screen.getByRole('button', { name: 'Kéo để đổi thứ tự: Danh sách món' })
    fireEvent.focus(handle)
    expect(
      document.querySelector('[data-preview-section="items"]')?.classList.contains('is-active'),
    ).toBe(true)
  })
})
