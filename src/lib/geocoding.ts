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

/** Số nhà ở đầu chuỗi khách gõ: "12", "12A", "12/3", "số 12", "Số nhà 12B". */
const QUERY_HOUSE_NUMBER_RE =
  /^(?:số\s*(?:nhà\s*)?)?(\d+[A-Za-z]*(?:[/-]\d+[A-Za-z]*)*)(?=\s|,|$)/iu

/** Từ chung không dùng để đối chiếu tên đường giữa câu nhập và gợi ý OSM. */
const ADDRESS_STOP_WORDS = new Set([
  'duong', 'pho', 'quan', 'huyen', 'phuong', 'xa', 'thi', 'tran', 'thanh', 'tp', 'tinh',
  'viet', 'nam', 'so', 'nha', 'hem', 'ngo', 'ngach', 'kiet', 'khu', 'to', 'dan', 'ap', 'thon',
])

/** Từ đứng ngay trước tên đường trong nhãn OSM (bỏ qua khi tìm số nhà). */
const STREET_PREFIX_WORDS = new Set(['duong', 'pho', 'dai', 'lo', 'hem', 'ngo', 'ngach', 'kiet'])

function normalizeTokens(value: string): string[] {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLocaleLowerCase('vi')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
}

/** Lấy số nhà ở đầu câu khách gõ (nếu có), giữ nguyên dạng khách viết: "12A", "12/3". */
export function extractQueryHouseNumber(query: string): string | null {
  const match = QUERY_HOUSE_NUMBER_RE.exec(query.trim())
  return match?.[1] ?? null
}

/**
 * OSM/Photon ở Việt Nam nhiều địa chỉ chỉ có tên đường, thiếu số nhà. Khi khách
 * đã gõ số nhà ở đầu câu và gợi ý khớp tên đường nhưng thiếu số nhà, giữ lại số
 * nhà khách gõ ở đầu nhãn để không bị ghi đè mất.
 */
export function withQueryHouseNumber(label: string, query: string): string {
  const houseNumber = extractQueryHouseNumber(query)
  if (!houseNumber) return label
  if (/^\s*\d/.test(label)) return label

  const match = QUERY_HOUSE_NUMBER_RE.exec(query.trim())
  const remainder = match ? query.trim().slice(match[0].length) : ''
  const queryTokens = normalizeTokens(remainder).filter(
    (token) => token.length >= 2 && !ADDRESS_STOP_WORDS.has(token),
  )
  if (queryTokens.length === 0) return label

  const labelTokens = normalizeTokens(label)
  const matchedIndexes: number[] = []
  labelTokens.forEach((token, index) => {
    if (queryTokens.includes(token)) matchedIndexes.push(index)
  })
  if (matchedIndexes.length === 0) return label

  // Nếu nhãn đã có số nhà ngay trước tên đường (vd "Bệnh viện X, 314 Đường Nguyễn Trãi") thì giữ nguyên.
  const hasHouseNumber = matchedIndexes.some((index) => {
    let j = index - 1
    while (j >= 0) {
      const token = labelTokens[j]
      if (token === undefined || !STREET_PREFIX_WORDS.has(token)) break
      j -= 1
    }
    const previous = j >= 0 ? labelTokens[j] : undefined
    return previous !== undefined && /^\d/.test(previous)
  })
  if (hasHouseNumber) return label

  return `${houseNumber} ${label}`
}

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
