import { isValidLatLng, roundCoordinate } from './geo'

export type AddressSuggestion = {
  id: string
  label: string
  lat: number
  lng: number
}

export type SearchAddressesOptions = {
  signal?: AbortSignal
  /** Thiên vị kết quả gần vị trí quán (lat/lon của Photon). */
  lat?: number | null
  lng?: number | null
  limit?: number
  timeoutMs?: number
}

type PhotonFeature = {
  geometry?: { coordinates?: unknown }
  properties?: unknown
}

const PHOTON_URL = 'https://photon.komoot.io/api/'
const MIN_QUERY_LENGTH = 3
const DEFAULT_LIMIT = 5
const DEFAULT_TIMEOUT_MS = 8_000

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function pushUnique(parts: string[], value: string) {
  if (!value) return
  const lower = value.toLocaleLowerCase('vi')
  if (parts.some((part) => part.toLocaleLowerCase('vi') === lower)) return
  parts.push(value)
}

/** Ghép nhãn dễ đọc từ các trường GeoJSON của Photon (OSM). */
export function buildSuggestionLabel(properties: Record<string, unknown>): string {
  const name = asString(properties.name)
  const street = asString(properties.street)
  const housenumber = asString(properties.housenumber)
  const streetLine = [housenumber, street].filter(Boolean).join(' ')
  const primary = streetLine || name
  const lowerPrimary = primary.toLocaleLowerCase('vi')
  const lowerName = name.toLocaleLowerCase('vi')
  const parts: string[] = []

  if (name && primary && lowerName !== lowerPrimary && !lowerPrimary.includes(lowerName)) {
    pushUnique(parts, name)
  }
  pushUnique(parts, primary)
  pushUnique(parts, asString(properties.locality))
  pushUnique(parts, asString(properties.district))
  pushUnique(parts, asString(properties.city))
  pushUnique(parts, asString(properties.state))

  const countryCode = asString(properties.countrycode).toUpperCase()
  if (countryCode && countryCode !== 'VN') pushUnique(parts, asString(properties.country))

  return parts.join(', ')
}

function parseSuggestion(feature: PhotonFeature): AddressSuggestion | null {
  const coordinates = feature.geometry?.coordinates
  if (!Array.isArray(coordinates) || coordinates.length < 2) return null
  const lngRaw: unknown = coordinates[0]
  const latRaw: unknown = coordinates[1]
  if (typeof lngRaw !== 'number' || typeof latRaw !== 'number') return null

  const lat = roundCoordinate(latRaw)
  const lng = roundCoordinate(lngRaw)
  if (!isValidLatLng(lat, lng)) return null

  if (!isRecord(feature.properties)) return null
  const label = buildSuggestionLabel(feature.properties)
  if (!label) return null

  const osmType = asString(feature.properties.osm_type)
  const osmId = feature.properties.osm_id
  const id =
    osmType && (typeof osmId === 'string' || typeof osmId === 'number')
      ? `${osmType}${String(osmId)}`
      : `${lat},${lng}`

  return { id, label, lat, lng }
}

/** Đọc phản hồi GeoJSON của Photon, bỏ kết quả thiếu toạ độ hoặc trùng. */
export function parsePhotonResponse(data: unknown): AddressSuggestion[] {
  if (!isRecord(data) || !Array.isArray(data.features)) return []
  const seen = new Set<string>()
  const suggestions: AddressSuggestion[] = []
  for (const raw of data.features) {
    if (!isRecord(raw)) continue
    const item = parseSuggestion(raw as PhotonFeature)
    if (!item || seen.has(item.id)) continue
    seen.add(item.id)
    suggestions.push(item)
  }
  return suggestions
}

/**
 * Gợi ý địa chỉ bằng Photon (dữ liệu OpenStreetMap, miễn phí — Q-04/FR-07).
 * Trả về mảng rỗng khi câu nhập dưới 3 ký tự; ném lỗi khi mạng/HTTP lỗi để
 * giao diện hiện thông báo và khách vẫn ghim tay được.
 */
export async function searchAddresses(
  query: string,
  options: SearchAddressesOptions = {},
): Promise<AddressSuggestion[]> {
  const q = query.trim()
  if (q.length < MIN_QUERY_LENGTH) return []

  const url = new URL(PHOTON_URL)
  url.searchParams.set('q', q)
  url.searchParams.set('limit', String(options.limit ?? DEFAULT_LIMIT))
  if (isValidLatLng(options.lat, options.lng)) {
    url.searchParams.set('lat', String(options.lat))
    url.searchParams.set('lon', String(options.lng))
  }

  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  const onAbort = () => controller.abort()
  if (options.signal) {
    if (options.signal.aborted) controller.abort()
    else options.signal.addEventListener('abort', onAbort, { once: true })
  }

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`Photon HTTP ${response.status}`)
    const data: unknown = await response.json()
    return parsePhotonResponse(data)
  } catch (error) {
    if (timedOut) throw new Error('GEOCODING_TIMEOUT')
    throw error
  } finally {
    clearTimeout(timer)
    options.signal?.removeEventListener('abort', onAbort)
  }
}
