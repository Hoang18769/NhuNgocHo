import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CategoryGroupForm } from './CategoryGroupForm'
import { saveCategoryGroup } from '@/data/menuAdmin'
import type { VariantChoice, VariantGroup } from '@/data/menuAdmin'

vi.mock('@/data/menuAdmin', async () => {
  const actual = await vi.importActual<typeof import('@/data/menuAdmin')>('@/data/menuAdmin')
  return { ...actual, saveCategoryGroup: vi.fn().mockResolvedValue(1) }
})

afterEach(cleanup)

const EXISTING_GROUP: VariantGroup = {
  id: 50,
  category_id: 1,
  product_id: null,
  name: 'Chế biến',
  min_select: 1,
  max_select: 1,
  sort_order: 0,
}

const EXISTING_CHOICES: VariantChoice[] = [
  {
    id: 500,
    group_id: 50,
    name: 'Thường',
    price_delta: 0,
    is_default: true,
    is_available: true,
    sort_order: 0,
  },
  {
    id: 501,
    group_id: 50,
    name: 'Chiên',
    price_delta: 5000,
    is_default: false,
    is_available: true,
    sort_order: 1,
  },
]

function renderForm(overrides: Partial<Parameters<typeof CategoryGroupForm>[0]> = {}) {
  return render(
    <CategoryGroupForm
      categoryId={1}
      categoryName="Kimbap"
      sharedGroups={[EXISTING_GROUP]}
      onClose={vi.fn()}
      onSaved={vi.fn()}
      {...overrides}
    />,
  )
}

describe('CategoryGroupForm — FR-37a (nhóm lựa chọn chung của danh mục)', () => {
  it('chặn trùng tên nhóm chung trong cùng danh mục (bỏ qua hoa thường/khoảng trắng)', () => {
    renderForm()

    fireEvent.change(screen.getByLabelText('Tên nhóm'), { target: { value: '  chế BIẾN ' } })
    fireEvent.change(screen.getByLabelText('Tên lựa chọn 1'), { target: { value: 'Thường' } })
    fireEvent.click(screen.getByText('Lưu'))

    expect(screen.getByText(/Danh mục đã có nhóm chung/)).toBeTruthy()
    expect(saveCategoryGroup).not.toHaveBeenCalled()
  })

  it('bắt nhập tên lựa chọn và lưu nhóm chung mới', async () => {
    const mockSave = vi.mocked(saveCategoryGroup)
    mockSave.mockClear()
    renderForm()

    fireEvent.change(screen.getByLabelText('Tên nhóm'), { target: { value: 'Size' } })
    fireEvent.click(screen.getByText('Lưu'))
    expect(screen.getByText('Có lựa chọn chưa nhập tên.')).toBeTruthy()
    expect(mockSave).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Tên lựa chọn 1'), { target: { value: 'M' } })
    fireEvent.click(screen.getByText('Lưu'))

    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1))
    expect(mockSave.mock.calls[0]?.[0]).toMatchObject({
      category_id: 1,
      name: 'Size',
      min_select: 1,
      max_select: 1,
      choices: [{ name: 'M', price_delta: 0, is_default: true, is_available: true }],
    })
  })

  it('sửa nhóm giữ id nhóm và id lựa chọn cũ', async () => {
    const mockSave = vi.mocked(saveCategoryGroup)
    mockSave.mockClear()
    renderForm({ group: EXISTING_GROUP, groupChoices: EXISTING_CHOICES })

    fireEvent.change(screen.getByLabelText('Phụ thu lựa chọn 2'), {
      target: { value: '6000' },
    })
    fireEvent.click(screen.getByText('Lưu'))

    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1))
    const draft = mockSave.mock.calls[0]?.[0]
    expect(draft?.id).toBe(50)
    expect(draft?.choices.map((choice) => choice.id)).toEqual([500, 501])
    expect(draft?.choices[1]?.price_delta).toBe(6000)
  })

  it('Escape đóng hộp thoại và Enter gửi form', async () => {
    const onClose = vi.fn()
    const mockSave = vi.mocked(saveCategoryGroup)
    mockSave.mockClear()
    const { container } = renderForm({ onClose })

    fireEvent.change(screen.getByLabelText('Tên nhóm'), { target: { value: 'Size' } })
    fireEvent.change(screen.getByLabelText('Tên lựa chọn 1'), { target: { value: 'M' } })
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1))

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
