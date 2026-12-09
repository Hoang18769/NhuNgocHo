import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ProductForm } from './ProductForm'
import type { Category, TemplateOption } from '@/data/menuAdmin'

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
})
