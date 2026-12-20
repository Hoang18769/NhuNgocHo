import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildSuggestionLabel,
  parsePhotonResponse,
  searchAddresses,
} from './geocoding'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

const RESPONSE = {
  type: 'FeatureCollection',
  features: [
    {
      geometry: { coordinates: [106.6750459, 10.7568827] },
      properties: {
        osm_type: 'W',
        osm_id: 189067626,
        housenumber: '314',
        street: 'Đường Nguyễn Trãi',
        name: 'Bệnh viện Nguyễn Trãi',
        district: 'An Đông',
        city: 'Thành phố Hồ Chí Minh',
        countrycode: 'VN',
      },
    },
    {
      geometry: { coordinates: [106.6750459, 10.7568827] },
      properties: {
        osm_type: 'W',
        osm_id: 189067626,
        housenumber: '314',
        street: 'Đường Nguyễn Trãi',
      },
    },
    {
      geometry: { coordinates: [200, 10] },
      properties: { osm_type: 'N', osm_id: 2, name: 'Toạ độ sai' },
    },
    {
      geometry: { coordinates: [106.7, 10.77] },
      properties: { osm_type: 'N', osm_id: 3 },
    },
  ],
}

describe('searchAddresses — gợi ý địa chỉ Photon/OSM', () => {
  it('không gọi mạng khi câu nhập dưới 3 ký tự', async () => {
    await expect(searchAddresses(' 12 ')).resolves.toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('gửi q, limit, thiên vị toạ độ quán và đọc kết quả GeoJSON', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => RESPONSE,
    })

    const result = await searchAddresses(' 314 Nguyễn Trãi ', {
      lat: 10.7769,
      lng: 106.7009,
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [input, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
    expect(input.origin + input.pathname).toBe('https://photon.komoot.io/api/')
    expect(input.searchParams.get('q')).toBe('314 Nguyễn Trãi')
    expect(input.searchParams.get('limit')).toBe('5')
    expect(input.searchParams.get('lat')).toBe('10.7769')
    expect(input.searchParams.get('lon')).toBe('106.7009')
    expect(init.method).toBe('GET')
    expect(init.signal).toBeInstanceOf(AbortSignal)

    expect(result).toEqual([
      {
        id: 'W189067626',
        label: 'Bệnh viện Nguyễn Trãi, 314 Đường Nguyễn Trãi, An Đông, Thành phố Hồ Chí Minh',
        lat: 10.756883,
        lng: 106.675046,
      },
    ])
  })

  it('bỏ kết quả trùng, thiếu toạ độ hoặc ngoài miền hợp lệ', () => {
    expect(parsePhotonResponse(RESPONSE)).toHaveLength(1)
    expect(parsePhotonResponse({ features: 'không phải mảng' })).toEqual([])
    expect(parsePhotonResponse(null)).toEqual([])
  })

  it('ghép nhãn có tên địa điểm, bỏ phần trùng và thêm quốc gia ngoài Việt Nam', () => {
    expect(
      buildSuggestionLabel({
        name: 'Chợ Bến Thành',
        district: 'Bến Thành',
        city: 'Thành phố Hồ Chí Minh',
        countrycode: 'VN',
      }),
    ).toBe('Chợ Bến Thành, Bến Thành, Thành phố Hồ Chí Minh')

    expect(
      buildSuggestionLabel({
        name: 'Berlin',
        country: 'Germany',
        countrycode: 'DE',
      }),
    ).toBe('Berlin, Germany')
  })

  it('ném lỗi khi Photon trả HTTP lỗi để giao diện hiện thông báo', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 503, json: async () => ({}) })

    await expect(searchAddresses('Nguyễn Trãi')).rejects.toThrow('Photon HTTP 503')
  })
})
