import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { friendlyDataError } from '@/lib/errors'
import { notifyError, notifySuccess } from '@/lib/notify'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import {
  BILL_TEMPLATE_KEY,
  SETTING_GROUPS,
  fetchOpeningHours,
  fetchShopSettings,
  saveBillTemplate,
  saveOpeningHour,
  saveSettingValue,
} from '@/data/settings'
import {
  BILL_SIZES,
  BILL_SIZE_LABELS,
  DEFAULT_BILL_TEMPLATE,
  moveSection,
  parseBillTemplate,
  sectionLabel,
  type BillTemplate,
} from '@/lib/billTemplate'
import { uploadProductImage } from '@/data/storage'
import { isPushSupported, isAdminPushSubscribed, subscribeAdminPush, unsubscribeAdminPush } from '@/data/push'
import { describePushError } from '@/lib/pushErrors'
import { ImageInput } from '@/features/admin/ImageInput'
import { OperationsPanel } from '@/features/admin/OperationsPanel'
import type { OpeningHour, SettingField, SettingRow } from '@/data/settings'
import type { Json } from '@/types/database'

const DOW_LABELS = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']

function uploadPaymentQr(file: File): Promise<string> {
  return uploadProductImage(file, 'payment-qr')
}

function toInputValue(field: SettingField, value: unknown): string {
  if (value === null || value === undefined) return ''
  if (field.kind === 'boolean') return String(Boolean(value))
  return String(value)
}

function parseInput(field: SettingField, raw: string): Json {
  if (field.kind === 'boolean') return raw === 'true'
  if (field.kind === 'number') {
    if (raw.trim() === '') return null
    const value = Number(raw)
    if (Number.isNaN(value)) throw new Error(`“${field.label}” phải là số.`)
    if (field.min !== undefined && value < field.min) {
      throw new Error(`“${field.label}” không được nhỏ hơn ${field.min}.`)
    }
    return value
  }
  if (field.nullable && raw.trim() === '') return null
  return raw
}

/** A-08 — Cấu hình quán (/admin/settings). */
export function A08Settings() {
  const [state, setState] = useState<'loading' | 'error' | 'success'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [settings, setSettings] = useState<SettingRow[]>([])
  const [hours, setHours] = useState<OpeningHour[]>([])
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [hourDrafts, setHourDrafts] = useState<Record<number, { open: string; close: string }>>({})
  const [reloadKey, setReloadKey] = useState(0)
  const [message, setMessage] = useState<string | null>(null)
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [hoursOpen, setHoursOpen] = useState(false)
  const [billTemplate, setBillTemplate] = useState<BillTemplate>(() => ({
    ...DEFAULT_BILL_TEMPLATE,
    sections: [...DEFAULT_BILL_TEMPLATE.sections],
  }))
  const [adminPushSupported, setAdminPushSupported] = useState(false)
  const [adminPushSubscribed, setAdminPushSubscribed] = useState(false)
  const [adminPushBusy, setAdminPushBusy] = useState(false)
  const [adminPushMessage, setAdminPushMessage] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchShopSettings(), fetchOpeningHours()])
      .then(([settingRows, hourRows]) => {
        if (cancelled) return
        setSettings(settingRows)
        setHours(hourRows)
        const billRow = settingRows.find((row) => row.key === BILL_TEMPLATE_KEY)
        setBillTemplate(parseBillTemplate(billRow?.value))
        const nextDrafts: Record<string, string> = {}
        for (const row of settingRows) {
          const field = SETTING_GROUPS.flatMap((group) => group.fields).find(
            (candidate) => candidate.key === row.key,
          )
          nextDrafts[row.key] = field
            ? toInputValue(field, row.value)
            : String(row.value ?? '')
        }
        setDrafts(nextDrafts)
        setHourDrafts(
          Object.fromEntries(
            hourRows.map((hour) => [
              hour.id,
              { open: hour.open_time.slice(0, 5), close: hour.close_time.slice(0, 5) },
            ]),
          ),
        )
        setState('success')
        setAdminPushSupported(isPushSupported())
        if (isPushSupported()) {
          void isAdminPushSubscribed().then((v) => { if (!cancelled) setAdminPushSubscribed(v) })
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setState('error')
        setError(friendlyDataError(err))
      })
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  async function saveField(field: SettingField) {
    if (field.risky && !window.confirm(`Bạn chắc chắn muốn thay đổi “${field.label}”?`)) return
    setError(null)
    setMessage(null)
    setSavingKey(field.key)
    try {
      const value = parseInput(field, drafts[field.key] ?? '')
      await saveSettingValue(field.key, value)
      const msg = `Đã lưu “${field.label}”.`
      setMessage(msg)
      notifySuccess(msg)
    } catch (err) {
      const msg = friendlyDataError(err)
      setError(msg)
      notifyError(msg)
    } finally {
      setSavingKey(null)
    }
  }

  async function saveHour(hour: OpeningHour) {
    const draft = hourDrafts[hour.id]
    if (!draft) return
    setError(null)
    setMessage(null)
    setSavingKey(`hour-${hour.id}`)
    try {
      await saveOpeningHour(hour.id, `${draft.open}:00`, `${draft.close}:00`)
      const msg = `Đã lưu giờ ${DOW_LABELS[hour.dow] ?? hour.dow}.`
      setMessage(msg)
      notifySuccess(msg)
    } catch (err) {
      const msg = friendlyDataError(err)
      setError(msg)
      notifyError(msg)
    } finally {
      setSavingKey(null)
    }
  }

  async function saveBill() {
    setError(null)
    setMessage(null)
    setSavingKey(BILL_TEMPLATE_KEY)
    try {
      await saveBillTemplate(billTemplate)
      const msg = 'Đã lưu mẫu hoá đơn.'
      setMessage(msg)
      notifySuccess(msg)
    } catch (err) {
      const msg = friendlyDataError(err)
      setError(msg)
      notifyError(msg)
    } finally {
      setSavingKey(null)
    }
  }

  async function toggleAdminPush() {
    setAdminPushBusy(true)
    setAdminPushMessage(null)
    try {
      if (adminPushSubscribed) {
        const r = await unsubscribeAdminPush()
        if (r.ok) { setAdminPushSubscribed(false); setAdminPushMessage('Đã tắt thông báo đẩy.') }
        else setAdminPushMessage(r.error ?? 'Không tắt được.')
      } else {
        const r = await subscribeAdminPush()
        if (r.ok) { setAdminPushSubscribed(true); setAdminPushMessage('Đã bật thông báo đẩy.') }
        else setAdminPushMessage(describePushError(r.error))
      }
    } catch (err) {
      setAdminPushMessage(err instanceof Error ? err.message : 'Lỗi không xác định.')
    } finally {
      setAdminPushBusy(false)
    }
  }

  const knownKeys = new Set([
    ...SETTING_GROUPS.flatMap((group) => group.fields.map((f) => f.key)),
    BILL_TEMPLATE_KEY,
  ])
  const extraSettings = settings.filter((row) => !knownKeys.has(row.key))

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader>
        <span className="admin-field__hint">
          Đổi xong bấm Lưu ở từng ô. Web khách cập nhật ngay, không cần deploy lại.
        </span>
      </AdminPageHeader>

      <div className="admin-panel">
        {message ? <p className="admin-success">{message}</p> : null}
        {error ? <p className="admin-error">{error}</p> : null}

        <ScreenState
          state={state}
          errorMessage={error ?? 'Không tải được cấu hình.'}
          onRetry={() => setReloadKey((key) => key + 1)}
        >
          <OperationsPanel onChanged={() => setReloadKey((key) => key + 1)} />

          <button
            type="button"
            className="admin-subheading admin-collapse__toggle"
            aria-expanded={hoursOpen}
            aria-controls="admin-opening-hours"
            onClick={() => setHoursOpen((open) => !open)}
          >
            <span>Giờ mở cửa</span>
            <ChevronDown className="admin-collapse__chevron" aria-hidden="true" />
          </button>
          <div className="admin-list" id="admin-opening-hours" hidden={!hoursOpen}>
            {hours.map((hour) => {
              const draft = hourDrafts[hour.id] ?? { open: '09:00', close: '21:00' }
              return (
                <div className="admin-field-row" key={hour.id}>
                  <div className="admin-field-row__text">
                    <span className="admin-row__title">
                      {DOW_LABELS[hour.dow] ?? `Thứ ${hour.dow}`}
                    </span>
                  </div>
                  <div className="admin-field-row__control admin-field-row__control--hours">
                    <input
                      type="time"
                      className="admin-input admin-input--time"
                      value={draft.open}
                      onChange={(event) =>
                        setHourDrafts((prev) => ({
                          ...prev,
                          [hour.id]: { ...draft, open: event.target.value },
                        }))
                      }
                      aria-label={`Giờ mở ${DOW_LABELS[hour.dow] ?? hour.dow}`}
                    />
                    <span className="admin-field-row__sep" aria-hidden="true">
                      →
                    </span>
                    <input
                      type="time"
                      className="admin-input admin-input--time"
                      value={draft.close}
                      onChange={(event) =>
                        setHourDrafts((prev) => ({
                          ...prev,
                          [hour.id]: { ...draft, close: event.target.value },
                        }))
                      }
                      aria-label={`Giờ đóng ${DOW_LABELS[hour.dow] ?? hour.dow}`}
                    />
                    <button
                      type="button"
                      className="button button--secondary"
                      onClick={() => void saveHour(hour)}
                      disabled={savingKey === `hour-${hour.id}`}
                    >
                      Lưu
                    </button>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="admin-panel admin-bill-template" style={{ marginBottom: 'var(--space-4)' }}>
            <p className="admin-subheading">Mẫu hoá đơn</p>
            <p className="admin-field__hint">
              Thông tin quán trên đầu hoá đơn, lời cảm ơn cuối bill, thứ tự khối và kích thước ảnh in.
            </p>
            <div className="admin-bill-template__grid">
              <div className="admin-field">
                <label className="admin-field__label" htmlFor="bill-shop-name">
                  Tên quán
                </label>
                <input
                  id="bill-shop-name"
                  className="admin-input"
                  value={billTemplate.shopName}
                  onChange={(event) =>
                    setBillTemplate((prev) => ({ ...prev, shopName: event.target.value }))
                  }
                />
              </div>
              <div className="admin-field">
                <label className="admin-field__label" htmlFor="bill-shop-phone">
                  SĐT quán
                </label>
                <input
                  id="bill-shop-phone"
                  className="admin-input"
                  value={billTemplate.shopPhone}
                  onChange={(event) =>
                    setBillTemplate((prev) => ({ ...prev, shopPhone: event.target.value }))
                  }
                />
              </div>
              <div className="admin-field admin-bill-template__wide">
                <label className="admin-field__label" htmlFor="bill-shop-address">
                  Địa chỉ quán
                </label>
                <input
                  id="bill-shop-address"
                  className="admin-input"
                  value={billTemplate.shopAddress}
                  onChange={(event) =>
                    setBillTemplate((prev) => ({ ...prev, shopAddress: event.target.value }))
                  }
                />
              </div>
              <div className="admin-field admin-bill-template__wide">
                <label className="admin-field__label" htmlFor="bill-footer">
                  Lời cảm ơn
                </label>
                <input
                  id="bill-footer"
                  className="admin-input"
                  value={billTemplate.footer}
                  onChange={(event) =>
                    setBillTemplate((prev) => ({ ...prev, footer: event.target.value }))
                  }
                />
              </div>
            </div>

            <div className="admin-field">
              <span className="admin-field__label">Kích thước</span>
              <div
                className="admin-bill-template__sizes"
                role="group"
                aria-label="Kích thước hoá đơn"
              >
                {BILL_SIZES.map((size) => (
                  <button
                    key={size}
                    type="button"
                    className={`button button--sm ${
                      billTemplate.size === size ? 'button--primary' : 'button--secondary'
                    }`}
                    aria-pressed={billTemplate.size === size}
                    onClick={() => setBillTemplate((prev) => ({ ...prev, size }))}
                  >
                    {BILL_SIZE_LABELS[size]}
                  </button>
                ))}
              </div>
            </div>

            <div className="admin-field">
              <span className="admin-field__label">Thứ tự khối trên hoá đơn</span>
              <ol className="admin-bill-template__sections">
                {billTemplate.sections.map((id, index) => (
                  <li key={id} className="admin-bill-template__section">
                    <span className="admin-bill-template__section-label">{sectionLabel(id)}</span>
                    <span className="admin-bill-template__section-actions">
                      <button
                        type="button"
                        className="button button--ghost button--sm"
                        aria-label={`Đưa ${sectionLabel(id)} lên`}
                        disabled={index === 0}
                        onClick={() =>
                          setBillTemplate((prev) => ({
                            ...prev,
                            sections: moveSection(prev.sections, index, -1),
                          }))
                        }
                      >
                        Lên
                      </button>
                      <button
                        type="button"
                        className="button button--ghost button--sm"
                        aria-label={`Đưa ${sectionLabel(id)} xuống`}
                        disabled={index === billTemplate.sections.length - 1}
                        onClick={() =>
                          setBillTemplate((prev) => ({
                            ...prev,
                            sections: moveSection(prev.sections, index, 1),
                          }))
                        }
                      >
                        Xuống
                      </button>
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="admin-actions">
              <button
                type="button"
                className="button button--primary"
                disabled={savingKey === BILL_TEMPLATE_KEY}
                onClick={() => void saveBill()}
              >
                {savingKey === BILL_TEMPLATE_KEY ? 'Đang lưu…' : 'Lưu mẫu hoá đơn'}
              </button>
            </div>
          </div>

          <div className="admin-panel" style={{ marginBottom: 'var(--space-4)' }}>
            <p className="admin-subheading">Thông báo đẩy (admin)</p>
            <p className="admin-field__hint">
              Bật để nhận thông báo hệ thống (Android) khi có đơn mới hoặc tin nhắn mới, kể cả khi đóng tab.
            </p>
            {adminPushSupported ? (
              <div className="admin-field-row">
                <button
                  type="button"
                  className={`button ${adminPushSubscribed ? 'button--secondary' : 'button--primary'}`}
                  onClick={() => void toggleAdminPush()}
                  disabled={adminPushBusy}
                >
                  {adminPushBusy ? 'Đang xử lý…' : adminPushSubscribed ? 'Tắt thông báo đẩy' : 'Bật thông báo đẩy'}
                </button>
                {adminPushMessage ? <p className="admin-form-message" role="status">{adminPushMessage}</p> : null}
              </div>
            ) : (
              <p className="admin-field__hint">Thiết bị/trình duyệt không hỗ trợ thông báo đẩy.</p>
            )}
          </div>

          {SETTING_GROUPS.map((group) => {
            const rows = group.fields
              .map((field) => settings.find((row) => row.key === field.key))
              .filter((row): row is SettingRow => Boolean(row))
            if (rows.length === 0) return null
            return (
              <div key={group.title}>
                <p className="admin-subheading">{group.title}</p>
                <div className="admin-list">
                  {group.fields.map((field) => {
                    const row = settings.find((setting) => setting.key === field.key)
                    if (!row) return null
                    return (
                      <div className="admin-field-row" key={field.key}>
                        <div className="admin-field-row__text">
                          <span className="admin-row__title">
                            {field.label}
                            {field.unit ? ` (${field.unit})` : ''}
                          </span>
                          {row.description ? (
                            <span className="admin-row__meta">{row.description}</span>
                          ) : null}
                        </div>
                        <div className="admin-field-row__control">
                          {field.kind === 'boolean' ? (
                            <label className="admin-checkbox">
                              <input
                                type="checkbox"
                                checked={drafts[field.key] === 'true'}
                                onChange={(event) =>
                                  setDrafts((prev) => ({
                                    ...prev,
                                    [field.key]: String(event.target.checked),
                                  }))
                                }
                              />
                              Bật
                            </label>
                          ) : field.kind === 'longtext' ? (
                            <textarea
                              className="admin-input admin-textarea--short"
                              value={drafts[field.key] ?? ''}
                              onChange={(event) =>
                                setDrafts((prev) => ({ ...prev, [field.key]: event.target.value }))
                              }
                              aria-label={field.label}
                            />
                          ) : field.key === 'payment_qr_image_url' ? (
                            <ImageInput
                              value={drafts[field.key] || null}
                              onChange={(url) =>
                                setDrafts((prev) => ({ ...prev, [field.key]: url ?? '' }))
                              }
                              upload={uploadPaymentQr}
                              label={field.label}
                              hint="Chọn ảnh QR MoMo (JPG, PNG, WebP) hoặc dán bằng Ctrl/Cmd+V, rồi bấm Lưu."
                              disabled={savingKey === field.key}
                            />
                          ) : (
                            <input
                              className="admin-input"
                              type={field.kind === 'number' ? 'number' : 'text'}
                              step={field.step}
                              value={drafts[field.key] ?? ''}
                              onChange={(event) =>
                                setDrafts((prev) => ({ ...prev, [field.key]: event.target.value }))
                              }
                              aria-label={field.label}
                            />
                          )}
                          <button
                            type="button"
                            className="button button--secondary"
                            onClick={() => void saveField(field)}
                            disabled={savingKey === field.key}
                          >
                            Lưu
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}

          {extraSettings.length > 0 ? (
            <div>
              <p className="admin-subheading">Khoá khác trong DB</p>
              <p className="admin-field__hint">
                Các khoá chưa có trong form. Sửa ở trang CSDL nếu cần.
              </p>
              <div className="admin-list">
                {extraSettings.map((row) => (
                  <div className="admin-row" key={row.key}>
                    <div className="admin-row__main">
                      <span className="admin-row__title">{row.key}</span>
                      <span className="admin-row__meta">{JSON.stringify(row.value)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </ScreenState>
      </div>
    </section>
  )
}
