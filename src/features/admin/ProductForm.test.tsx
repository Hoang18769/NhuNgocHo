import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ProductForm } from './ProductForm'
import { saveProduct } from '@/data/menuAdmin'
import type {
  Category,
  TemplateOption,
  VariantChoice,
  VariantGroup,
} from '@/data/menuAdmin'

vi.mock('@/data/menuAdmin', async () => {
  const actual = await vi.importActual<typeof import('@/data/menuAdmin')>('@/data/menuAdmin')
  return { ...actual, saveProduct: vi.fn().mockResolvedValue(1) }
})
vi.mock('@/data/storage', () => ({ uploadProductImage: vi.fn() }))

afterEach(cleanup)

const CATEGORIES: Category[] = [
  {
    id: 1,
    name: 'Kimbap',
    kind: 'normal',
    sort_order: 0,
    is_active: true,
  },
]

const TEMPLATES: TemplateOption[] = [
  {
    id: 7,
    name: 'Size đồ uống',
    group_name: 'Chọn size',
    min_select: 1,
    max_select: 1,
    choices: [
      { name: 'M', price_delta: 0, is_default: true, is_available: true },
      { name: 'L', price_delta: 10000, is_default: false, is_available: true },
    ],
  },
]

const CATEGORY_GROUPS: VariantGroup[] = [
  {
    id: 50,
    category_id: 1,
    product_id: null,
    name: 'Chế biến',
    min_select: 1,
    max_select: 1,
    sort_order: 0,
  },
]

const CATEGORY_CHOICES: VariantChoice[] = [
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
  {
    id: 502,
    group_id: 50,
    name: 'Mix(chiên + thường)',
    price_delta: 5000,
    is_default: false,
    is_available: true,
    sort_order: 2,
  },
]

function renderForm(overrides: Partial<Parameters<typeof ProductForm>[0]> = {}) {
  return render(
    <ProductForm
      categories={CATEGORIES}
      toppings={[]}
      groups={[]}
      choices={[]}
      toppingIds={[]}
      onClose={vi.fn()}
      onSaved={vi.fn()}
      {...overrides}
    />,
  )
}

describe('ProductForm — A-06 (FR-36, FR-37, FR-38)', () => {
  it('áp mẫu vào món: sao chép nhóm và lựa chọn của mẫu', () => {
    renderForm({ templates: TEMPLATES })

    fireEvent.change(screen.getByLabelText('Áp mẫu lựa chọn'), { target: { value: '7' } })

    expect(screen.getByDisplayValue('Chọn size')).toBeTruthy()
    expect(screen.getByDisplayValue('M')).toBeTruthy()
    expect(screen.getByDisplayValue('L')).toBeTruthy()
  })

  it('không áp trùng nhóm đã có trên món', () => {
    renderForm({ templates: TEMPLATES })

    const select = screen.getByLabelText('Áp mẫu lựa chọn')
    fireEvent.change(select, { target: { value: '7' } })
    fireEvent.change(select, { target: { value: '7' } })

    expect(screen.getAllByDisplayValue('Chọn size')).toHaveLength(1)
    expect(screen.getByText(/Món đã có nhóm/)).toBeTruthy()
  })

  it('hiện giá cuối = giá gốc + phụ thu để đối chiếu menu giấy', () => {
    renderForm({ templates: TEMPLATES })

    fireEvent.change(screen.getByLabelText('Áp mẫu lựa chọn'), { target: { value: '7' } })

    fireEvent.change(screen.getByLabelText('Giá gốc (đ)').ownerDocument.getElementById('p-price') as HTMLInputElement, {
      target: { value: '25000' },
    })

    expect(screen.getByText('25.000đ')).toBeTruthy()
    expect(screen.getByText('35.000đ')).toBeTruthy()
    expect(screen.getByText('+10.000đ')).toBeTruthy()
  })

  it('cảnh báo trùng tên nhưng không chặn gõ', () => {
    renderForm({ siblings: [{ id: 99, name: 'Kimbap cá ngừ' }] })

    fireEvent.change(screen.getByLabelText('Tên món'), {
      target: { value: 'kimbap cá ngừ' },
    })

    expect(screen.getByText(/Đã có món cùng tên/)).toBeTruthy()
    expect((screen.getByLabelText('Tên món') as HTMLInputElement).value).toBe('kimbap cá ngừ')
  })

  it('không cảnh báo khi tên khác', () => {
    renderForm({ siblings: [{ id: 99, name: 'Kimbap cá ngừ' }] })

    fireEvent.change(screen.getByLabelText('Tên món'), { target: { value: 'Kimbap bò' } })

    expect(screen.queryByText(/Đã có món cùng tên/)).toBeNull()
  })

  it('hiện nhóm chung của danh mục và tùy chỉnh riêng cho món, bỏ tùy chỉnh được', () => {
    renderForm({ categoryGroups: CATEGORY_GROUPS, choices: CATEGORY_CHOICES })

    expect(screen.getByText(/Nhóm lựa chọn chung của danh mục/)).toBeTruthy()
    expect(screen.getByText('(chung)')).toBeTruthy()
    expect(screen.getByText('Tùy chỉnh cho món này')).toBeTruthy()

    fireEvent.click(screen.getByText('Tùy chỉnh cho món này'))

    expect(screen.getByText(/Món này đang tùy chỉnh riêng tất cả nhóm chung/)).toBeTruthy()
    expect(screen.getAllByDisplayValue('Mix(chiên + thường)')).toHaveLength(1)
    expect(screen.getByText(/Tùy chỉnh riêng: nhóm này thay nhóm chung/)).toBeTruthy()

    fireEvent.click(screen.getByText('Dùng lại nhóm chung'))

    expect(screen.queryByText(/Món này đang tùy chỉnh riêng tất cả/)).toBeNull()
    expect(screen.getByText('Tùy chỉnh cho món này')).toBeTruthy()
  })

  it('bảng giá cuối gồm cả nhóm chung của danh mục', () => {
    renderForm({ categoryGroups: CATEGORY_GROUPS, choices: CATEGORY_CHOICES })

    fireEvent.change(document.getElementById('p-price') as HTMLInputElement, {
      target: { value: '20000' },
    })

    expect(screen.getByText('20.000đ')).toBeTruthy()
    expect(screen.getAllByText('25.000đ')).toHaveLength(2)
    expect(screen.getAllByText('+5.000đ')).toHaveLength(2)
    expect(screen.getByText('Chế biến (chung)')).toBeTruthy()
  })

  it('lưu tùy chỉnh riêng thành nhóm của món, không lấy id của nhóm chung', async () => {
    const mockSave = vi.mocked(saveProduct)
    mockSave.mockClear()
    renderForm({ categoryGroups: CATEGORY_GROUPS, choices: CATEGORY_CHOICES })

    fireEvent.change(screen.getByLabelText('Tên món'), { target: { value: 'Kimbap chiên' } })
    fireEvent.click(screen.getByText('Tùy chỉnh cho món này'))
    fireEvent.click(screen.getByText('Lưu món'))

    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1))
    const draft = mockSave.mock.calls[0]?.[0]
    expect(draft?.groups).toHaveLength(1)
    expect(draft?.groups[0]?.id).toBeUndefined()
    expect(draft?.groups[0]?.name).toBe('Chế biến')
    expect(draft?.groups[0]?.choices.map((choice) => choice.name)).toEqual([
      'Thường',
      'Chiên',
      'Mix(chiên + thường)',
    ])
    expect(draft?.groups[0]?.choices.every((choice) => choice.id === undefined)).toBe(true)
  })

  it('chặn hai nhóm riêng trùng tên và số chọn tối thiểu dưới 1', async () => {
    const mockSave = vi.mocked(saveProduct)
    mockSave.mockClear()
    renderForm()

    fireEvent.change(screen.getByLabelText('Tên món'), { target: { value: 'Món thử' } })
    fireEvent.click(screen.getByText('+ Thêm nhóm'))
    fireEvent.change(screen.getByLabelText('Tên nhóm 1'), { target: { value: 'Size' } })
    fireEvent.change(screen.getByLabelText('Tên lựa chọn 1'), { target: { value: 'M' } })
    fireEvent.click(screen.getByText('+ Thêm nhóm'))
    fireEvent.change(screen.getByLabelText('Tên nhóm 2'), { target: { value: ' size ' } })

    fireEvent.click(screen.getByText('Lưu món'))
    expect(screen.getByText(/Có hai nhóm lựa chọn cùng tên/)).toBeTruthy()
    expect(mockSave).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Tên nhóm 2'), { target: { value: 'Đá' } })
    const secondChoiceName = screen.getAllByLabelText('Tên lựa chọn 1')[1]
    fireEvent.change(secondChoiceName as HTMLInputElement, { target: { value: 'Ít đá' } })
    fireEvent.change(document.getElementById('g-min-0') as HTMLInputElement, {
      target: { value: '0' },
    })
    fireEvent.click(screen.getByText('Lưu món'))
    expect(screen.getByText(/số chọn tối thiểu phải từ 1 trở lên/)).toBeTruthy()
    expect(mockSave).not.toHaveBeenCalled()
  })

  it('bàn phím: Enter gửi form, Tab quay vòng trong hộp thoại, Escape đóng', async () => {
    const onClose = vi.fn()
    const mockSave = vi.mocked(saveProduct)
    mockSave.mockClear()
    const { container } = renderForm({ onClose })

    const nameInput = screen.getByLabelText('Tên món') as HTMLInputElement
    expect(document.activeElement).toBe(nameInput)
    fireEvent.change(nameInput, { target: { value: 'Món bàn phím' } })

    const form = container.querySelector('form') as HTMLFormElement
    fireEvent.submit(form)
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1))
    expect(mockSave.mock.calls[0]?.[0]?.name).toBe('Món bàn phím')

    const focusables = form.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )
    const first = focusables[0] as HTMLElement
    const last = focusables[focusables.length - 1] as HTMLElement
    last.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(first)

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
