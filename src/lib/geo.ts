/**
 * Khoảng cách đường chim bay giữa hai toạ độ (km), khớp công thức SQL
 * `public.calc_distance_km` (bán kính Trái Đất 6371 km, làm tròn 2 chữ số).
 */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180
  const cosValue =
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lng2) - rad(lng1)) +
    Math.sin(rad(lat1)) * Math.sin(rad(lat2))
  const clamped = Math.min(1, Math.max(-1, cosValue))
  const km = 6371 * Math.acos(clamped)
  return Math.round(km * 100) / 100
}

export function isValidLatLng(lat: number | null | undefined, lng: number | null | undefined): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  )
}

/** Toạ độ lưu vào `numeric(9,6)` nên làm tròn 6 chữ số. */
export function roundCoordinate(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000
}

export function formatDistanceKm(value: number): string {
  return `${new Intl.NumberFormat('vi-VN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)} km`
}

export function formatCoordinates(lat: number, lng: number): string {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`
}
