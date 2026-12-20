import { useState } from 'react'
import type { AddressInput, CustomerAddress } from '@/data/customerProfile'
import { formatDistanceKm, distanceKm, isValidLatLng } from '@/lib/geo'
import type { AddressSuggestion } from '@/lib/geocoding'
import { AddressSuggestions } from './AddressSuggestions'
import { MapPicker } from './MapPicker'

export type AddressDraft = {
  label: string
  recipient: string
  phone: string
  address: string
  lat: number | null
  lng: number | null
  locateNote: string
}

export function emptyAddressDraft(): AddressDraft {
  return { label: '', recipient: '', phone: '', address: '', lat: null, lng: null, locateNote: '' }
}

export function addressToDraft(address: CustomerAddress): AddressDraft {
  return {
    label: address.label ?? '',
    recipient: address.recipient_name ?? '',
    phone: address.recipient_phone ?? '',
    address: address.address ?? '',
    lat: address.lat ?? null,
    lng: address.lng ?? null,
    locateNote: address.locate_note ?? '',
  }
}

export function draftToAddressInput(
  draft: AddressDraft,
  fallbackName: string,
  fallbackPhone: string,
): AddressInput {
  return {
    label: draft.label.trim() || null,
    recipient_name: draft.recipient.trim() || fallbackName,
    recipient_phone: draft.phone.trim() || fallbackPhone,
    address: draft.address.trim(),
    lat: draft.lat,
    lng: draft.lng,
    locate_note: draft.locateNote.trim() || null,
  }
}

type AddressFormProps = {
  title: string
  submitLabel: string
  cancelLabel?: string
  draft: AddressDraft
  onChange: (next: AddressDraft) => void
  onSubmit: () => void
  onCancel: () => void
  busy?: boolean
  shopLat: number | null
  shopLng: number | null
  maxKm?: number | null
  customerName?: string | null
  customerPhone?: string | null
  requirePin?: boolean
  /** Đặt trong một form khác (C-05) thì không bọc `<form>` để tránh lồng form. */
  embedded?: boolean
}

/** Form dùng chung cho thêm/sửa địa chỉ ở C-09 và thêm địa chỉ ở C-05 (FR-07, FR-19). */
export function AddressForm({
  title,
  submitLabel,
  cancelLabel = 'Đóng',
  draft,
  onChange,
  onSubmit,
  onCancel,
  busy = false,
  shopLat,
  shopLng,
  maxKm = null,
  customerName,
  customerPhone,
  requirePin = false,
  embedded = false,
}: AddressFormProps) {
  const [suggestTick, setSuggestTick] = useState(0)
  const pinReady = isValidLatLng(draft.lat, draft.lng)
  const shopReady = isValidLatLng(shopLat, shopLng)
  const applySuggestion = (suggestion: AddressSuggestion) => {
    onChange({
      ...draft,
      address: suggestion.label,
      lat: suggestion.lat,
      lng: suggestion.lng,
    })
  }
  const distance =
    pinReady && shopReady
      ? distanceKm(shopLat as number, shopLng as number, draft.lat as number, draft.lng as number)
      : null
  const overMax = distance !== null && maxKm !== null && distance > maxKm
  const canSubmit = Boolean(draft.address.trim()) && (!requirePin || pinReady) && !busy

  const body = (submitType: 'submit' | 'button') => (
    <>
      <p className="customer-inline-form__title">{title}</p>
      <div className="customer-fields-row">
        <label className="customer-field">
          <span>Nhãn địa chỉ</span>
          <input
            value={draft.label}
            onChange={(event) => onChange({ ...draft, label: event.target.value })}
            placeholder="Nhà riêng, văn phòng…"
          />
        </label>
        <label className="customer-field">
          <span>Tên người nhận</span>
          <input
            value={draft.recipient}
            onChange={(event) => onChange({ ...draft, recipient: event.target.value })}
            placeholder={customerName ?? 'Tên người nhận'}
          />
        </label>
        <label className="customer-field">
          <span>Số điện thoại</span>
          <input
            type="tel"
            inputMode="tel"
            value={draft.phone}
            onChange={(event) => onChange({ ...draft, phone: event.target.value })}
            placeholder={customerPhone ?? '09xx xxx xxx'}
          />
        </label>
      </div>
      <div className="address-field">
        <label className="customer-field">
          <span>Địa chỉ</span>
          <textarea
            rows={2}
            value={draft.address}
            onChange={(event) => {
              onChange({ ...draft, address: event.target.value })
              setSuggestTick((tick) => tick + 1)
            }}
            placeholder="Số nhà, đường, phường/xã, quận/huyện"
            required
          />
        </label>
        <AddressSuggestions
          query={draft.address}
          searchTick={suggestTick}
          onSelect={applySuggestion}
          shopLat={shopLat}
          shopLng={shopLng}
        />
      </div>
      <div className="customer-field address-form__map-field">
        <span>
          Vị trí ghim trên bản đồ{' '}
          {requirePin ? <b aria-hidden="true">*</b> : <small>(cần có để đặt giao hàng)</small>}
        </span>
        <MapPicker
          lat={draft.lat}
          lng={draft.lng}
          shopLat={shopLat}
          shopLng={shopLng}
          onChange={({ lat, lng }) => onChange({ ...draft, lat, lng })}
        />
      </div>
      {distance !== null ? (
        <p
          className={`address-form__distance${overMax ? ' is-over' : ''}`}
          role={overMax ? 'alert' : 'status'}
        >
          Cách quán {formatDistanceKm(distance)}
          {maxKm !== null
            ? overMax
              ? ` — vượt quá phạm vi giao hàng tối đa ${formatDistanceKm(maxKm)}.`
              : ` (trong phạm vi giao hàng tối đa ${formatDistanceKm(maxKm)}).`
            : '.'}
        </p>
      ) : pinReady && !shopReady ? (
        <p className="address-form__distance is-over" role="alert">
          Chưa tính được khoảng cách vì quán chưa cấu hình vị trí.
        </p>
      ) : !pinReady && requirePin ? (
        <p className="address-form__distance is-over" role="alert">
          Vui lòng ghim vị trí trên bản đồ để dùng địa chỉ này cho đơn giao hàng.
        </p>
      ) : null}
      <label className="customer-field">
        <span>Ghi chú tìm địa chỉ</span>
        <textarea
          rows={2}
          value={draft.locateNote}
          onChange={(event) => onChange({ ...draft, locateNote: event.target.value })}
          placeholder="Ví dụ: đối diện quán ABC, cổng màu xanh, gọi khi đến"
        />
      </label>
      <div className="customer-actions">
        {submitType === 'submit' ? (
          <button type="submit" className="button button--primary" disabled={!canSubmit}>
            {submitLabel}
          </button>
        ) : (
          <button
            type="button"
            className="button button--primary"
            disabled={!canSubmit}
            onClick={onSubmit}
          >
            {submitLabel}
          </button>
        )}
        <button type="button" className="button button--secondary" onClick={onCancel}>
          {cancelLabel}
        </button>
      </div>
    </>
  )

  if (embedded) {
    return <div className="customer-inline-form address-form">{body('button')}</div>
  }

  return (
    <form
      className="customer-inline-form address-form"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      {body('submit')}
    </form>
  )
}
