import { useEffect, useRef, useState } from 'react'
import * as L from 'leaflet'
import { Crosshair, X } from 'lucide-react'
import { formatCoordinates, isValidLatLng, roundCoordinate } from '@/lib/geo'

type MapPickerProps = {
  lat: number | null
  lng: number | null
  onChange: (next: { lat: number | null; lng: number | null }) => void
  shopLat?: number | null
  shopLng?: number | null
}

const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>'

/**
 * Bản đồ OpenStreetMap (Leaflet, không dùng API bản đồ trả phí — Q-04/FR-07).
 * Chạm vào bản đồ hoặc dùng vị trí hiện tại để ghim; toạ độ trả về đã làm tròn
 * 6 chữ số cho khớp `numeric(9,6)`.
 */
export function MapPicker({ lat, lng, onChange, shopLat, shopLng }: MapPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markerRef = useRef<L.CircleMarker | null>(null)
  const shopMarkerRef = useRef<L.CircleMarker | null>(null)
  const onChangeRef = useRef(onChange)
  const mountedRef = useRef(true)
  const [locating, setLocating] = useState(false)
  const [geoMessage, setGeoMessage] = useState<string | null>(null)
  const [geoError, setGeoError] = useState(false)

  const hasPin = isValidLatLng(lat, lng)
  const hasShop = isValidLatLng(shopLat, shopLng)

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    const container = containerRef.current
    if (!container || mapRef.current) return

    const initialLat = hasPin ? lat : hasShop ? shopLat : 16
    const initialLng = hasPin ? lng : hasShop ? shopLng : 107
    const map = L.map(container, {
      center: [initialLat as number, initialLng as number],
      zoom: hasPin ? 16 : hasShop ? 14 : 5,
      scrollWheelZoom: false,
    })

    L.tileLayer(TILE_URL, {
      maxZoom: 19,
      attribution: TILE_ATTRIBUTION,
    }).addTo(map)

    map.on('click', (event: L.LeafletMouseEvent) => {
      onChangeRef.current({
        lat: roundCoordinate(event.latlng.lat),
        lng: roundCoordinate(event.latlng.lng),
      })
    })

    mapRef.current = map
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => map.invalidateSize())
        : null
    observer?.observe(container)

    return () => {
      observer?.disconnect()
      map.off()
      map.remove()
      mapRef.current = null
      markerRef.current = null
      shopMarkerRef.current = null
    }
    // Chỉ khởi tạo một lần; toạ độ thay đổi được đồng bộ ở các effect dưới.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (hasPin) {
      const position = L.latLng(lat as number, lng as number)
      if (!markerRef.current) {
        markerRef.current = L.circleMarker(position, {
          radius: 10,
          color: '#ffffff',
          weight: 3,
          fillColor: '#a61b1b',
          fillOpacity: 1,
        })
          .addTo(map)
          .bindTooltip('Vị trí giao hàng')
      } else {
        markerRef.current.setLatLng(position)
      }
      map.setView(position, Math.max(map.getZoom(), 15))
    } else if (markerRef.current) {
      markerRef.current.remove()
      markerRef.current = null
    }
  }, [hasPin, lat, lng])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (hasShop) {
      const position = L.latLng(shopLat as number, shopLng as number)
      if (!shopMarkerRef.current) {
        shopMarkerRef.current = L.circleMarker(position, {
          radius: 8,
          color: '#ffffff',
          weight: 2,
          fillColor: '#2c6e8f',
          fillOpacity: 1,
        })
          .addTo(map)
          .bindTooltip('Vị trí quán')
      } else {
        shopMarkerRef.current.setLatLng(position)
      }
      if (!hasPin) map.setView(position, Math.max(map.getZoom(), 14))
    } else if (shopMarkerRef.current) {
      shopMarkerRef.current.remove()
      shopMarkerRef.current = null
    }
  }, [hasShop, shopLat, shopLng, hasPin])

  function locateMe() {
    setGeoError(false)
    setGeoMessage(null)
    if (!('geolocation' in navigator)) {
      setGeoError(true)
      setGeoMessage('Trình duyệt không hỗ trợ lấy vị trí hiện tại. Bạn chạm trực tiếp lên bản đồ để ghim.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!mountedRef.current) return
        setLocating(false)
        setGeoMessage('Đã lấy vị trí hiện tại. Bạn có thể chạm lại bản đồ để điều chỉnh.')
        onChangeRef.current({
          lat: roundCoordinate(position.coords.latitude),
          lng: roundCoordinate(position.coords.longitude),
        })
      },
      (error) => {
        if (!mountedRef.current) return
        setLocating(false)
        setGeoError(true)
        if (error.code === error.PERMISSION_DENIED) {
          setGeoMessage('Bạn chưa cho phép lấy vị trí. Hãy chạm trực tiếp lên bản đồ để ghim.')
        } else if (error.code === error.TIMEOUT) {
          setGeoMessage('Lấy vị trí quá lâu. Bạn thử lại hoặc chạm trực tiếp lên bản đồ.')
        } else {
          setGeoMessage('Không lấy được vị trí hiện tại. Bạn thử lại hoặc chạm trực tiếp lên bản đồ.')
        }
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    )
  }

  return (
    <div className="map-picker">
      <div
        ref={containerRef}
        className="map-picker__canvas"
        role="application"
        aria-label="Bản đồ OpenStreetMap để ghim vị trí giao hàng"
      />
      <div className="map-picker__toolbar">
        <button
          type="button"
          className="button button--secondary map-picker__button"
          onClick={locateMe}
          disabled={locating}
        >
          <Crosshair aria-hidden="true" />
          {locating ? 'Đang lấy vị trí…' : 'Dùng vị trí hiện tại'}
        </button>
        {hasPin ? (
          <button
            type="button"
            className="button button--secondary map-picker__button"
            onClick={() => {
              setGeoMessage(null)
              setGeoError(false)
              onChange({ lat: null, lng: null })
            }}
          >
            <X aria-hidden="true" /> Xoá ghim
          </button>
        ) : null}
      </div>
      {geoMessage ? (
        <p
          className={`map-picker__message${geoError ? ' is-error' : ''}`}
          role={geoError ? 'alert' : 'status'}
        >
          {geoMessage}
        </p>
      ) : null}
      <p className="map-picker__coords" aria-live="polite">
        {hasPin ? (
          <>
            Đã ghim vị trí: <strong>{formatCoordinates(lat as number, lng as number)}</strong>
          </>
        ) : (
          'Chưa ghim vị trí. Chạm vào bản đồ để chọn điểm giao hàng.'
        )}
      </p>
      {!hasShop ? (
        <p className="map-picker__hint">Quán chưa cấu hình vị trí trên bản đồ.</p>
      ) : null}
      <p className="map-picker__hint">
        Bản đồ OpenStreetMap. Chạm để ghim; nếu đang ở địa chỉ nhận hàng, bấm Dùng vị trí hiện tại.
      </p>
    </div>
  )
}
