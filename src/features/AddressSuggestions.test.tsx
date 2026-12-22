import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AddressSuggestion } from '@/lib/geocoding'
import { AddressSuggestions } from './AddressSuggestions'

const searchAddresses = vi.fn()

vi.mock('@/lib/geocoding', async () => {
  const actual = await vi.importActual<typeof import('@/lib/geocoding')>('@/lib/geocoding')
  return {
    ...actual,
    searchAddresses: (...args: unknown[]) => searchAddresses(...args),
  }
})

const SUGGESTION: AddressSuggestion = {
  id: 'W1',
  label: '314 Đường Nguyễn Trãi, An Đông, Thành phố Hồ Chí Minh',
  lat: 10.756883,
  lng: 106.675046,
}

beforeEach(() => {
  searchAddresses.mockResolvedValue([])
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderSuggestions(query: string, searchTick: number, onSelect = vi.fn()) {
  const props = {
    query,
    searchTick,
    onSelect,
    shopLat: 10.7769,
    shopLng: 106.7009,
    debounceMs: 0,
  }
  const view = render(<AddressSuggestions {...props} />)
  return {
    ...view,
    onSelect,
    type(nextQuery: string, nextTick: number) {
      view.rerender(<AddressSuggestions {...props} query={nextQuery} searchTick={nextTick} />)
    },
  }
}

describe('AddressSuggestions — gợi ý địa chỉ OSM', () => {
  it('chỉ tìm khi khách gõ đủ 3 ký tự', async () => {
    const view = renderSuggestions('', 0)
    view.type('12', 1)

    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
    expect(searchAddresses).not.toHaveBeenCalled()
  })

  it('gọi Photon với thiên vị quán, hiện gợi ý và chọn xong thì điền toạ độ', async () => {
    searchAddresses.mockResolvedValue([SUGGESTION])
    const view = renderSuggestions('', 0)
    view.type('314 Nguyen Trai', 1)

    const option = await screen.findByRole('button', { name: new RegExp(SUGGESTION.label) })
    expect(searchAddresses).toHaveBeenCalledWith('314 Nguyen Trai', {
      signal: expect.any(AbortSignal),
      lat: 10.7769,
      lng: 106.7009,
    })
    expect(screen.getByText(/Chọn địa chỉ gợi ý để tự ghim/)).toBeTruthy()

    fireEvent.click(option)
    expect(view.onSelect).toHaveBeenCalledWith(SUGGESTION)
    expect(screen.queryByRole('button', { name: new RegExp(SUGGESTION.label) })).toBeNull()
  })

  it('báo lỗi mạng và vẫn để khách ghim tay', async () => {
    searchAddresses.mockRejectedValue(new Error('offline'))
    const view = renderSuggestions('', 0)
    view.type('314 Nguyen Trai', 1)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Không tìm được gợi ý địa chỉ. Bạn vẫn có thể ghim trực tiếp trên bản đồ.',
    )
  })

  it('báo khi không có gợi ý phù hợp', async () => {
    searchAddresses.mockResolvedValue([])
    const view = renderSuggestions('', 0)
    view.type('khong co dia chi nay', 1)

    expect(await screen.findByText(/Không tìm thấy địa chỉ phù hợp/)).toBeTruthy()
  })

  it('gợi ý OSM thiếu số nhà vẫn giữ số nhà khách đã gõ khi hiện và khi chọn', async () => {
    searchAddresses.mockResolvedValue([
      {
        id: 'N1',
        label: 'Lê Lợi, Bến Nghé, Quận 1, Thành phố Hồ Chí Minh',
        lat: 10.774,
        lng: 106.702,
      },
    ])
    const view = renderSuggestions('', 0)
    view.type('99 Lê Lợi', 1)

    const option = await screen.findByRole('button', { name: /99 Lê Lợi, Bến Nghé/ })
    expect(option).toBeTruthy()
    expect(screen.getByText(/có thể thiếu số nhà/)).toBeTruthy()
    fireEvent.click(option)
    expect(view.onSelect).toHaveBeenCalledWith({
      id: 'N1',
      label: '99 Lê Lợi, Bến Nghé, Quận 1, Thành phố Hồ Chí Minh',
      lat: 10.774,
      lng: 106.702,
    })
  })
})
