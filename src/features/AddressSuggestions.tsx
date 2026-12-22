import { useEffect, useRef, useState } from 'react'
import { MapPin } from 'lucide-react'
import { searchAddresses, withQueryHouseNumber, type AddressSuggestion } from '@/lib/geocoding'

type AddressSuggestionsProps = {
  query: string
  /**
   * Tăng lên mỗi lần khách gõ địa chỉ. Chỉ tìm khi giá trị này đổi, để mở form
   * sửa địa chỉ hoặc chọn gợi ý xong không tự bật lại danh sách.
   */
  searchTick: number
  onSelect: (suggestion: AddressSuggestion) => void
  shopLat?: number | null
  shopLng?: number | null
  debounceMs?: number
}

type SuggestionsStatus = 'idle' | 'loading' | 'ready' | 'error'

const MIN_QUERY_LENGTH = 3

/** Danh sách gợi ý địa chỉ OSM (Photon); chọn một dòng để tự điền toạ độ và ghim. */
export function AddressSuggestions({
  query,
  searchTick,
  onSelect,
  shopLat = null,
  shopLng = null,
  debounceMs = 400,
}: AddressSuggestionsProps) {
  const [items, setItems] = useState<AddressSuggestion[]>([])
  const [status, setStatus] = useState<SuggestionsStatus>('idle')
  const lastTickRef = useRef(searchTick)
  const abortRef = useRef<AbortController | null>(null)
  const queryRef = useRef(query)
  const shopRef = useRef({ lat: shopLat, lng: shopLng })

  useEffect(() => {
    queryRef.current = query
    shopRef.current = { lat: shopLat, lng: shopLng }
  })

  useEffect(() => {
    if (searchTick === lastTickRef.current) return
    lastTickRef.current = searchTick

    abortRef.current?.abort()
    abortRef.current = null

    const q = queryRef.current.trim()
    if (q.length < MIN_QUERY_LENGTH) {
      setItems([])
      setStatus('idle')
      return
    }

    const controller = new AbortController()
    abortRef.current = controller
    setItems([])
    setStatus('idle')

    const timer = setTimeout(() => {
      if (controller.signal.aborted) return
      setStatus('loading')
      searchAddresses(q, {
        signal: controller.signal,
        lat: shopRef.current.lat,
        lng: shopRef.current.lng,
      })
        .then((results) => {
          if (controller.signal.aborted) return
          setItems(results)
          setStatus('ready')
        })
        .catch(() => {
          if (controller.signal.aborted) return
          setItems([])
          setStatus('error')
        })
    }, debounceMs)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [searchTick, debounceMs])

  function choose(item: AddressSuggestion) {
    abortRef.current?.abort()
    abortRef.current = null
    setItems([])
    setStatus('idle')
    onSelect(item)
  }

  if (status === 'idle') return null

  return (
    <div className="address-suggestions" aria-live="polite">
      {status === 'loading' ? (
        <p className="address-suggestions__status" role="status">
          Đang tìm địa chỉ gợi ý…
        </p>
      ) : null}
      {status === 'error' ? (
        <p className="address-suggestions__status is-error" role="alert">
          Không tìm được gợi ý địa chỉ. Bạn vẫn có thể ghim trực tiếp trên bản đồ.
        </p>
      ) : null}
      {status === 'ready' && items.length === 0 ? (
        <p className="address-suggestions__status" role="status">
          Không tìm thấy địa chỉ phù hợp. Bạn thử nhập thêm số nhà/đường hoặc ghim trực tiếp trên bản đồ.
        </p>
      ) : null}
      {status === 'ready' && items.length > 0 ? (
        <>
          <p className="address-suggestions__title">Chọn địa chỉ gợi ý để tự ghim trên bản đồ</p>
          <ul className="address-suggestions__list">
            {items.map((item) => {
              const label = withQueryHouseNumber(item.label, query)
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className="address-suggestions__item"
                    onClick={() => choose({ ...item, label })}
                  >
                    <MapPin aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          <p className="address-suggestions__status">
            Gợi ý OpenStreetMap có thể thiếu số nhà — số nhà bạn đã nhập được giữ lại khi chọn; bạn có thể sửa lại sau.
          </p>
          <p className="address-suggestions__attribution">
            Gợi ý địa chỉ từ{' '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              OpenStreetMap
            </a>{' '}
            (Photon)
          </p>
        </>
      ) : null}
    </div>
  )
}
