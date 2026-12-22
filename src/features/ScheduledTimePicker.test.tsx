import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ScheduledTimePicker } from './ScheduledTimePicker'

afterEach(cleanup)

const MIN = new Date(2026, 11, 21, 10, 5, 30).getTime()
const MAX = MIN + 24 * 3_600_000

function renderPicker(value = '2026-12-21T11:06', onChange = vi.fn()) {
  render(
    <ScheduledTimePicker
      value={value}
      onChange={onChange}
      minMs={MIN}
      maxMs={MAX}
      labelledBy="scheduled-for-label"
    />,
  )
  return { onChange }
}

function optionText(selectLabel: string, value: string): HTMLOptionElement {
  const select = screen.getByLabelText(selectLabel) as HTMLSelectElement
  const match = Array.from(select.options).find((item) => Number(item.value) === Number(value))
  if (!match) throw new Error(`Không có option ${value} trong ${selectLabel}`)
  return match
}

function option(selectLabel: string, value: string): HTMLOptionElement {
  return optionText(selectLabel, value)
}

describe('ScheduledTimePicker — tiếng Việt, 24 giờ, không chọn giờ đã qua', () => {
  it('hiển thị ngày/tháng/năm, giờ 00–23, phút và tóm tắt tiếng Việt', () => {
    renderPicker()

    expect((screen.getByLabelText('Ngày lấy món') as HTMLSelectElement).value).toBe('21')
    expect((screen.getByLabelText('Tháng lấy món') as HTMLSelectElement).value).toBe('12')
    expect((screen.getByLabelText('Năm lấy món') as HTMLSelectElement).value).toBe('2026')
    expect((screen.getByLabelText('Giờ lấy món') as HTMLSelectElement).value).toBe('11')
    expect((screen.getByLabelText('Phút lấy món') as HTMLSelectElement).value).toBe('6')
    expect(screen.getByText('Thứ Hai, 21/12/2026 lúc 11:06')).toBeTruthy()
    expect(option('Giờ lấy món', '00').textContent).toBe('00')
    expect(option('Giờ lấy món', '23').textContent).toBe('23')
    expect(option('Phút lấy món', '6').textContent).toBe('06')
    expect((screen.getByLabelText('Giờ lấy món') as HTMLSelectElement).textContent).not.toMatch(
      /AM|PM/,
    )
  })

  it('khoá ngày, giờ, phút trước mốc sớm nhất và sau mốc muộn nhất', () => {
    renderPicker()

    expect(option('Ngày lấy món', '20').disabled).toBe(true)
    expect(option('Ngày lấy món', '21').disabled).toBe(false)
    expect(option('Ngày lấy món', '22').disabled).toBe(false)
    expect(option('Giờ lấy món', '9').disabled).toBe(true)
    expect(option('Giờ lấy món', '10').disabled).toBe(false)

    // Cùng ngày, chọn khung 10h: phút 05 (10:05) trước mốc 10:05:30 vẫn bị khoá.
    cleanup()
    renderPicker('2026-12-21T10:06')
    expect(option('Phút lấy món', '5').disabled).toBe(true)
    expect(option('Phút lấy món', '6').disabled).toBe(false)

    // Ngày mai (22/12) mốc muộn nhất là 10:05:30 → từ 10:06 trở đi bị khoá.
    cleanup()
    renderPicker('2026-12-22T10:05')
    expect(option('Ngày lấy món', '22').disabled).toBe(false)
    expect(option('Giờ lấy món', '9').disabled).toBe(false)
    expect(option('Giờ lấy món', '10').disabled).toBe(false)
    expect(option('Giờ lấy món', '11').disabled).toBe(true)
    expect(option('Phút lấy món', '5').disabled).toBe(false)
    expect(option('Phút lấy món', '6').disabled).toBe(true)
  })

  it('chọn ngày mai nhưng giờ hiện tại vượt mốc muộn nhất thì tự kẹp về mốc hợp lệ', () => {
    const { onChange } = renderPicker('2026-12-21T11:06')

    fireEvent.change(screen.getByLabelText('Ngày lấy món'), { target: { value: '22' } })
    expect(onChange).toHaveBeenCalledWith('2026-12-22T10:05')
  })

  it('đổi về ngày trước mốc sớm nhất có giây lẻ thì làm tròn lên phút kế tiếp', () => {
    const { onChange } = renderPicker('2026-12-22T10:05')

    fireEvent.change(screen.getByLabelText('Ngày lấy món'), { target: { value: '21' } })
    expect(onChange).toHaveBeenCalledWith('2026-12-21T10:06')
  })

  it('chọn giờ/phút mới phát ra đúng giá trị datetime-local', () => {
    const { onChange } = renderPicker('2026-12-21T11:06')

    fireEvent.change(screen.getByLabelText('Giờ lấy món'), { target: { value: '14' } })
    expect(onChange).toHaveBeenCalledWith('2026-12-21T14:06')
    fireEvent.change(screen.getByLabelText('Phút lấy món'), { target: { value: '45' } })
    expect(onChange).toHaveBeenCalledWith('2026-12-21T11:45')
  })
})
