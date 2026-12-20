import { useCallback, useEffect, useState } from 'react'
import { friendlyDataError } from '@/lib/errors'
import { notifyError, notifySuccess } from '@/lib/notify'
import {
  addClosedDate,
  fetchAcceptingState,
  fetchClosedDates,
  removeClosedDate,
  setAccepting,
  todayInShopTimeZone,
} from '@/data/shopState'
import type { AcceptingState, ClosedDate } from '@/data/shopState'
import { formatDateTime } from '@/lib/datetime'

const PAUSE_OPTIONS = [
  { label: '30 phút', minutes: 30 },
  { label: '60 phút', minutes: 60 },
  { label: '120 phút', minutes: 120 },
  { label: 'Đến khi mở lại', minutes: null },
] as const

/**
 * FR-28/BR-34 + BR-35: nhận đơn, tạm ngưng, ngày nghỉ ngoại lệ.
 *
 * Tạm ngưng và mở lại đi qua RPC `admin_set_accepting_orders` để khách thấy
 * hiệu lực ngay (FR-40). Ngày nghỉ ghi thẳng bảng `closed_dates` vì RLS admin
 * cho phép và không có nghiệp vụ phụ.
 */
export function OperationsPanel({ onChanged }: { onChanged?: () => void }) {
  const [state, setState] = useState<AcceptingState | null>(null)
  const [dates, setDates] = useState<ClosedDate[]>([])
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pauseMinutes, setPauseMinutes] = useState<string>('60')
  const [newDay, setNewDay] = useState(() => todayInShopTimeZone())
  const [newLabel, setNewLabel] = useState('')

  const load = useCallback(async () => {
    try {
      const [acceptingState, closed] = await Promise.all([fetchAcceptingState(), fetchClosedDates()])
      setState(acceptingState)
      setDates(closed)
      setError(null)
    } catch (err) {
      setError(friendlyDataError(err))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function applyAccepting(accepting: boolean, until: string | null) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await setAccepting(accepting, until)
      await load()
      const msg = accepting ? 'Đã mở lại nhận đơn.' : 'Đã tạm ngưng nhận đơn.'
      setMessage(msg)
      notifySuccess(msg)
      onChanged?.()
    } catch (err) {
      const msg = friendlyDataError(err)
      setError(msg)
      notifyError(msg)
    } finally {
      setBusy(false)
    }
  }

  async function handleAddDay() {
    if (!newDay) {
      const msg = 'Chọn ngày cần đóng.'
      setError(msg)
      notifyError(msg)
      return
    }
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await addClosedDate(newDay, newLabel.trim() || null)
      await load()
      setNewDay('')
      setNewLabel('')
      const msg = 'Đã thêm ngày nghỉ.'
      setMessage(msg)
      notifySuccess(msg)
      onChanged?.()
    } catch (err) {
      const msg = friendlyDataError(err)
      setError(msg)
      notifyError(msg)
    } finally {
      setBusy(false)
    }
  }

  async function handleRemoveDay(day: string) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await removeClosedDate(day)
      await load()
      const msg = 'Đã bỏ ngày nghỉ.'
      setMessage(msg)
      notifySuccess(msg)
      onChanged?.()
    } catch (err) {
      const msg = friendlyDataError(err)
      setError(msg)
      notifyError(msg)
    } finally {
      setBusy(false)
    }
  }

  const pausedUntil = state?.pausedUntil ?? null
  const accepting = state?.accepting ?? true

  return (
    <>
      <p className="admin-subheading">Nhận đơn</p>
      <div className="admin-list">
        <div className={`admin-field-row${accepting ? '' : ' admin-field-row--split'}`}>
          <div className="admin-field-row__text">
            <span className="admin-row__title">
              {accepting ? 'Đang nhận đơn' : 'Đang tạm ngưng'}
            </span>
            <span className="admin-row__meta">
              {accepting
                ? 'Khách đặt được đơn lấy ngay, hẹn giờ và giao hàng.'
                : pausedUntil
                  ? `Tự mở lại lúc ${formatDateTime(pausedUntil)}.`
                  : 'Mở lại bằng tay. Đơn đang có không bị ảnh hưởng.'}
            </span>
          </div>
          <div
            className={`admin-field-row__control${accepting ? ' admin-field-row__control--nowrap' : ''}`}
          >
            {accepting ? (
              <>
                <select
                  className="admin-input"
                  aria-label="Thời gian tạm ngưng"
                  value={pauseMinutes}
                  disabled={busy}
                  onChange={(event) => setPauseMinutes(event.target.value)}
                >
                  {PAUSE_OPTIONS.map((option) => (
                    <option key={option.label} value={option.minutes ?? 'manual'}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="button button--secondary"
                  disabled={busy}
                  onClick={() => {
                    const minutes = pauseMinutes === 'manual' ? null : Number(pauseMinutes)
                    if (!window.confirm(`Tạm ngưng nhận đơn${minutes ? ` ${minutes} phút` : ' đến khi mở lại'}?`)) return
                    const until =
                      minutes === null ? null : new Date(Date.now() + minutes * 60_000).toISOString()
                    void applyAccepting(false, until)
                  }}
                >
                  Tạm ngưng
                </button>
              </>
            ) : (
              <button
                type="button"
                className="button button--primary"
                disabled={busy}
                onClick={() => void applyAccepting(true, null)}
              >
                Mở lại ngay
              </button>
            )}
          </div>
        </div>
      </div>

      <p className="admin-subheading">Ngày nghỉ ngoại lệ</p>
      <div className="admin-list">
        <div className="admin-field-row">
          <div className="admin-field-row__text">
            <span className="admin-row__title">Thêm ngày đóng cửa</span>
            <span className="admin-row__meta">
              Ghi đè lịch mở cửa theo thứ. Ngày này khách không đặt được, kể cả hẹn giờ.
            </span>
          </div>
          <div className="admin-field-row__control">
            <input
              className="admin-input"
              type="date"
              aria-label="Ngày đóng cửa"
              value={newDay}
              disabled={busy}
              onChange={(event) => setNewDay(event.target.value)}
            />
            <input
              className="admin-input"
              type="text"
              aria-label="Nhãn ngày nghỉ"
              placeholder="Lý do (tuỳ chọn)"
              value={newLabel}
              disabled={busy}
              onChange={(event) => setNewLabel(event.target.value)}
            />
            <button type="button" className="button button--secondary" disabled={busy} onClick={() => void handleAddDay()}>
              Thêm
            </button>
          </div>
        </div>

        {dates.length === 0 ? (
          <p className="admin-field__hint">Chưa có ngày nghỉ nào.</p>
        ) : (
          dates.map((row) => (
            <div className="admin-field-row admin-field-row--split" key={row.day}>
              <div className="admin-field-row__text">
                <span className="admin-row__title">{row.day}</span>
                {row.label ? <span className="admin-row__meta">{row.label}</span> : null}
              </div>
              <div className="admin-field-row__control">
                <button
                  type="button"
                  className="button button--ghost"
                  disabled={busy}
                   onClick={() => {
                     if (!window.confirm(`Bỏ ngày nghỉ ${row.day}?`)) return
                     void handleRemoveDay(row.day)
                   }}
                >
                  Bỏ
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {message ? <p className="admin-field__hint">{message}</p> : null}
      {error ? <p className="admin-error">{error}</p> : null}
    </>
  )
}
