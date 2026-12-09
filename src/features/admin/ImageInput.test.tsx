import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ImageInput } from './ImageInput'

afterEach(cleanup)

const OLD_URL = 'https://example.test/old.webp'

function imageFile(name = 'mon.png', type = 'image/png') {
  return new File(['x'], name, { type })
}

describe('ImageInput', () => {
  it('chọn tệp: tải lên rồi trả URL mới', async () => {
    const onChange = vi.fn()
    const upload = vi.fn().mockResolvedValue('https://example.test/new.webp')
    const { container } = render(
      <ImageInput value={null} onChange={onChange} upload={upload} label="Ảnh món" />,
    )

    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [imageFile()] } })

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith('https://example.test/new.webp'),
    )
    expect(upload).toHaveBeenCalledTimes(1)
  })

  it('dán ảnh từ clipboard cũng tải lên', async () => {
    const onChange = vi.fn()
    const upload = vi.fn().mockResolvedValue('https://example.test/paste.webp')
    render(<ImageInput value={null} onChange={onChange} upload={upload} label="Ảnh món" />)

    fireEvent.paste(screen.getByRole('group', { name: /Ảnh món/i }), {
      clipboardData: {
        items: [
          {
            kind: 'file',
            type: 'image/png',
            getAsFile: () => imageFile('clip.png'),
          },
        ],
      },
    })

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith('https://example.test/paste.webp'),
    )
    expect(upload).toHaveBeenCalledTimes(1)
  })

  it('từ chối tệp không phải ảnh', async () => {
    const upload = vi.fn()
    const { container } = render(
      <ImageInput value={null} onChange={vi.fn()} upload={upload} label="Ảnh món" />,
    )

    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'menu.pdf', { type: 'application/pdf' })] },
    })

    expect(await screen.findByRole('alert')).toHaveTextContent('JPG, PNG hoặc WebP')
    expect(upload).not.toHaveBeenCalled()
  })

  it('giữ ảnh hiện tại khi tải lỗi', async () => {
    const onChange = vi.fn()
    const upload = vi.fn().mockRejectedValue(new Error('mat mang'))
    const { container } = render(
      <ImageInput value={OLD_URL} onChange={onChange} upload={upload} label="Ảnh món" />,
    )

    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [imageFile()] } })

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByAltText('Ảnh món')).toHaveAttribute('src', OLD_URL)
  })

  it('bỏ ảnh trả null', () => {
    const onChange = vi.fn()
    render(
      <ImageInput value={OLD_URL} onChange={onChange} upload={vi.fn()} label="Ảnh món" />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Bỏ ảnh' }))
    expect(onChange).toHaveBeenCalledWith(null)
  })
})
