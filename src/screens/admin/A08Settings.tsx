import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { friendlyDataError } from '@/lib/errors'
import { notifyError, notifySuccess } from '@/lib/notify'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import {
  BILL_TEMPLATE_KEY,
  PRINT_MODE_KEY,
  SETTING_GROUPS,
  fetchOpeningHours,
  fetchShopSettings,
  saveBillTemplate,
  saveOpeningHour,
  savePrintMode,
  saveSettingValue,
} from '@/data/settings'
import {
  DEFAULT_BILL_TEMPLATE,
  parseBillTemplate,
  type BillTemplate,
} from '@/lib/billTemplate'
import { BillTemplateEditor } from '@/features/admin/BillTemplateEditor'
import {
  checkAdminAppUpdate,
  getAdminAppInfo,
  getAdminAutoPrintEnabled,
  getAdminNotificationsEnabled,
  openAdminNotificationSettings,
  setAdminAutoPrintEnabled,
  setAdminNotificationsEnabled,
} from '@/lib/adminApp'
import { uploadProductImage } from '@/data/storage'
import { isPushSupported, isAdminPushSubscribed, subscribeAdminPush, unsubscribeAdminPush } from '@/data/push'
import { describePushError } from '@/lib/pushErrors'
import {
  PRINT_APPS,
  getPrintApp,
  parsePrintMode,
  setPrintApp,
  type PrintAppKey,
  type PrintMode,
} from '@/lib/printSettings'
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
    if (Number.isNaN(value)) throw new Error(`"${field.label}" phải là số.`)
    if (field.min !== undefined && value < field.min) {
      throw new Error(`"${field.label}" không được nhỏ hơn ${field.min}.`)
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
  // Trạng thái mở/đóng từng mục lớn trong trang Cấu hình.
  const [hoursOpen, setHoursOpen] = useState(false)
  const [billOpen, setBillOpen] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)
  const [androidOpen, setAndroidOpen] = useState(false)
  const [pushOpen, setPushOpen] = useState(false)
  const [groupOpen, setGroupOpen] = useState<Record<string, boolean>>({})
  const [billTemplate, setBillTemplate] = useState<BillTemplate>(() => ({
    ...DEFAULT_BILL_TEMPLATE,
    sections: [...DEFAULT_BILL_TEMPLATE.sections],
  }))
  const [adminPushSupported, setAdminPushSupported] = useState(false)
  const [adminPushSubscribed, setAdminPushSubscribed] = useState(false)
  const [adminPushBusy, setAdminPushBusy] = useState(false)
  const [adminPushMessage, setAdminPushMessage] = useState<string | null>(null)
  const [appInfo] = useState(() => getAdminAppInfo())
  const [autoPrintEnabled, setAutoPrintEnabled] = useState(() => getAdminAutoPrintEnabled())
  const [printMode, setPrintMode] = useState<PrintMode>(() => parsePrintMode(null))
  const [printApp, setPrintAppState] = useState<PrintAppKey>(() => getPrintApp())
  const [nativeNotifEnabled, setNativeNotifEnabled] = useState(() =>
    getAdminNotificationsEnabled(),
  )
  const [nativeNotifBusy, setNativeNotifBusy] = useState(false)
  const [nativeNotifMessage, setNativeNotifMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!appInfo) return
    const refresh = () => setNativeNotifEnabled(getAdminNotificationsEnabled())
    window.addEventListener('focus', refresh)
    window.addEventListener('nhungocho-native-resume', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      window.removeEventListener('nhungocho-native-resume', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [appInfo])

  async function toggleNativeNotifications(enabled: boolean) {
    setNativeNotifBusy(true)
    setNativeNotifMessage(null)
    try {
      const result = setAdminNotificationsEnabled(enabled)
      if (!result.ok) {
        setNativeNotifEnabled(getAdminNotificationsEnabled())
        setNativeNotifMessage(result.error ?? 'Không lưu được cài đặt thông báo.')
        return
      }
      setNativeNotifEnabled(result.enabled === true)
      setNativeNotifMessage(
        enabled
          ? 'Đã bật thông báo. Nếu Android hỏi quyền thông báo, hãy bấm Cho phép.'
          : 'Đã tắt thông báo.',
      )
    } finally {
      setNativeNotifBusy(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchShopSettings(), fetchOpeningHours()])
      .then(([settingRows, hourRows]) => {
        if (cancelled) return
        setSettings(settingRows)
        setHours(hourRows)
        const billRow = settingRows.find((row) => row.key === BILL_TEMPLATE_KEY)
        setBillTemplate(parseBillTemplate(billRow?.value))
        setPrintMode(parsePrintMode(settingRows.find((row) => row.key === PRINT_MODE_KEY)?.value))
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
    if (field.risky && !window.confirm(`Bạn chắc chắn muốn thay đổi "${field.label}"?`)) return
    setError(null)
    setMessage(null)
    setSavingKey(field.key)
    try {
      const value = parseInput(field, drafts[field.key] ?? '')
      await saveSettingValue(field.key, value)
      const msg = `Đã lưu "${field.label}".`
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

  async function changePrintMode(next: PrintMode) {
    if (next === printMode) return
    const prev = printMode
    setError(null)
    setMessage(null)
    setPrintMode(next)
    setSavingKey(PRINT_MODE_KEY)
    try {
      await savePrintMode(next)
      const msg =
        next === 'auto'
          ? 'Đã lưu hình thức in tự động.'
          : 'Đã lưu hình thức in thủ công (bảng chia sẻ).'
      setMessage(msg)
      notifySuccess(msg)
    } catch (err) {
      setPrintMode(prev)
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
    PRINT_MODE_KEY,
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

          {/* Giờ mở cửa */}
          <button
            type="button"
            className="admin-subheading admin-collapse__toggle"
            aria-expanded={hoursOpen}
            aria-controls="admin-opening-hours"
            onClick={() => setHoursOpen((o) => !o)}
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

          {/* Mẫu hoá đơn */}
          <div className="admin-panel admin-bill-template" style={{ marginBottom: 'var(--space-4)' }}>
            <button
              type="button"
              className="admin-subheading admin-collapse__toggle"
              aria-expanded={billOpen}
              aria-controls="admin-bill-template-body"
              onClick={() => setBillOpen((o) => !o)}
            >
              <span>Mẫu hoá đơn</span>
              <ChevronDown className="admin-collapse__chevron" aria-hidden="true" />
            </button>
            <div id="admin-bill-template-body" hidden={!billOpen}>
              <p className="admin-field__hint">
                Thông tin quán trên đầu hoá đơn, lời cảm ơn cuối bill, kích thước ảnh in và thứ tự
                khối (kéo thả để sắp xếp, xem trước ngay bên cạnh).
              </p>
              <BillTemplateEditor value={billTemplate} onChange={setBillTemplate} />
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
          </div>

          {/* Hình thức in hoá đơn */}
          <div className="admin-panel" style={{ marginBottom: 'var(--space-4)' }}>
            <button
              type="button"
              className="admin-subheading admin-collapse__toggle"
              aria-expanded={printOpen}
              aria-controls="admin-print-body"
              onClick={() => setPrintOpen((o) => !o)}
            >
              <span>Hình thức in hoá đơn</span>
              <ChevronDown className="admin-collapse__chevron" aria-hidden="true" />
            </button>
            <div id="admin-print-body" hidden={!printOpen}>
              <p className="admin-field__hint">
                Hình thức in lưu trong cấu hình quán (DB). Tự động chỉ mở đúng app in đã chọn tới
                màn hình chỉnh sửa ảnh — không tự bấm in. Nếu app chưa cài hoặc không mở được, app
                sẽ tự quay về bảng chia sẻ (thủ công).
              </p>
              <div role="radiogroup" aria-label="Hình thức in">
                <label
                  className="admin-field-row"
                  style={{ gap: '8px', alignItems: 'center', marginTop: 'var(--space-2)', cursor: 'pointer' }}
                >
                  <input
                    type="radio"
                    name="print-mode"
                    value="manual"
                    checked={printMode === 'manual'}
                    disabled={savingKey === PRINT_MODE_KEY}
                    onChange={() => void changePrintMode('manual')}
                  />
                  <span>Thủ công — hiển thị bảng chia sẻ để chọn app (mặc định)</span>
                </label>
                <label
                  className="admin-field-row"
                  style={{ gap: '8px', alignItems: 'center', marginTop: 'var(--space-1)', cursor: 'pointer' }}
                >
                  <input
                    type="radio"
                    name="print-mode"
                    value="auto"
                    checked={printMode === 'auto'}
                    disabled={savingKey === PRINT_MODE_KEY}
                    onChange={() => void changePrintMode('auto')}
                  />
                  <span>Tự động — mở thẳng app in đã chọn</span>
                </label>
              </div>
              {printMode === 'auto' ? (
                <div
                  role="radiogroup"
                  aria-label="Ứng dụng in"
                  style={{ marginTop: 'var(--space-2)' }}
                >
                  <p className="admin-field__hint">
                    Ứng dụng in tự động (chỉ lưu trên thiết bị này):
                  </p>
                  {PRINT_APPS.map((app) => (
                    <label
                      key={app.key}
                      className="admin-field-row"
                      style={{ gap: '8px', alignItems: 'center', marginTop: 'var(--space-1)', cursor: 'pointer' }}
                    >
                      <input
                        type="radio"
                        name="print-app"
                        value={app.key}
                        checked={printApp === app.key}
                        onChange={() => setPrintAppState(setPrintApp(app.key))}
                      />
                      <span>{app.label}</span>
                    </label>
                  ))}
                  {printApp === 'hereprint' ? (
                    <p className="admin-field__hint">
                      HerePrint bắt buộc kết nối máy in trước khi vào màn hình chỉnh sửa ảnh; nếu
                      chưa kết nối, app sẽ dừng ở màn hình kết nối máy in.
                    </p>
                  ) : null}
                </div>
              ) : null}
              <p className="admin-field__hint">
                Trên trình duyệt/PWA chỉ dùng bảng chia sẻ của trình duyệt. Tạm thời chế độ Tự
                động và lựa chọn app cũng mở bảng chia sẻ để chọn app (chờ hoàn thiện mở thẳng
                tới màn hình chỉnh sửa ảnh cho app in cold-start). Công tắc "Tự động in trong
                Aiyin" ở mục "Ứng dụng Android" vẫn là tuỳ chọn riêng (mặc định tắt).
              </p>
            </div>
          </div>

          {/* Ứng dụng Android */}
          <div className="admin-panel" style={{ marginBottom: 'var(--space-4)' }}>
            <button
              type="button"
              className="admin-subheading admin-collapse__toggle"
              aria-expanded={androidOpen}
              aria-controls="admin-android-body"
              onClick={() => setAndroidOpen((o) => !o)}
            >
              <span>Ứng dụng Android</span>
              <ChevronDown className="admin-collapse__chevron" aria-hidden="true" />
            </button>
            <div id="admin-android-body" hidden={!androidOpen}>
              {appInfo ? (
                <>
                  <p className="admin-field__hint">
                    Phiên bản {appInfo.versionName} (mã {appInfo.versionCode}). Ứng dụng tự kiểm
                    tra bản mới khi mở; bấm nút để kiểm tra ngay.
                  </p>
                  <div className="admin-actions">
                    <button
                      type="button"
                      className="button button--secondary"
                      onClick={() => checkAdminAppUpdate()}
                    >
                      Kiểm tra cập nhật
                    </button>
                  </div>
                  <label
                    className="admin-field-row"
                    style={{ gap: '8px', alignItems: 'center', marginTop: 'var(--space-3)', cursor: 'pointer' }}
                  >
                    <input
                      type="checkbox"
                      checked={autoPrintEnabled}
                      onChange={(event) => {
                        const next = event.target.checked
                        setAutoPrintEnabled(next)
                        setAdminAutoPrintEnabled(next)
                      }}
                    />
                    <span>Tự động in trong Aiyin</span>
                  </label>
                  <p className="admin-field__hint">
                    Mặc định tắt. Khi bật, bấm "In bill" sẽ tự mở Aiyin và tự bấm In → Lập tức in
                    (độ đậm 2) — cần bật Cài đặt → Trợ năng → "Tự động in hoá đơn". Tắt để tránh
                    ảnh hưởng ứng dụng ngân hàng.
                  </p>
                </>
              ) : (
                <>
                  <p className="admin-field__hint">
                    Tải APK quản trị để cài trên điện thoại Android (mở trong trình duyệt điện
                    thoại rồi cho phép cài ứng dụng không rõ nguồn). Tự động in trong Aiyin cần
                    bật Trợ năng → "Tự động in hoá đơn".
                  </p>
                  <div className="admin-actions">
                    <a
                      className="button button--primary"
                      href="/admin-app/nhungocho-admin.apk"
                      download="nhungocho-admin.apk"
                    >
                      Tải APK quản trị
                    </a>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Thông báo đẩy */}
          <div className="admin-panel" style={{ marginBottom: 'var(--space-4)' }}>
            <button
              type="button"
              className="admin-subheading admin-collapse__toggle"
              aria-expanded={pushOpen}
              aria-controls="admin-push-body"
              onClick={() => setPushOpen((o) => !o)}
            >
              <span>Thông báo đẩy (admin)</span>
              <ChevronDown className="admin-collapse__chevron" aria-hidden="true" />
            </button>
            <div id="admin-push-body" hidden={!pushOpen}>
              {appInfo ? (
                <>
                  <p className="admin-field__hint">
                    Báo đơn mới/request, nhắc duyệt request mỗi 10 phút, khách đồng ý hoặc từ
                    chối đề xuất và tin nhắn khách — kể cả khi đóng ứng dụng (dịch vụ nền của
                    app). Mặc định tắt.
                  </p>
                  <label
                    className="admin-field-row"
                    style={{ gap: '8px', alignItems: 'center', marginTop: 'var(--space-3)', cursor: 'pointer' }}
                  >
                    <input
                      type="checkbox"
                      checked={nativeNotifEnabled}
                      disabled={nativeNotifBusy}
                      onChange={(event) => void toggleNativeNotifications(event.target.checked)}
                    />
                    <span>Thông báo đơn mới &amp; tin nhắn khách</span>
                  </label>
                  {nativeNotifMessage ? (
                    <p className="admin-form-message" role="status">
                      {nativeNotifMessage}
                    </p>
                  ) : null}
                  <p className="admin-field__hint">
                    Lần đầu bật, Android sẽ hỏi quyền thông báo (Android 13+). Nếu không nhận
                    được khi đóng app, hãy cho phép ứng dụng chạy nền/tắt tối ưu pin (ColorOS) và
                    kiểm tra cài đặt thông báo.
                  </p>
                  <div className="admin-actions">
                    <button
                      type="button"
                      className="button button--secondary"
                      onClick={() => { openAdminNotificationSettings() }}
                    >
                      Mở cài đặt thông báo
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="admin-field__hint">
                    Bật để nhận thông báo hệ thống (Android) khi có đơn mới hoặc tin nhắn mới, kể
                    cả khi đóng tab.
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
                </>
              )}
            </div>
          </div>

          {/* Các nhóm cấu hình từ DB */}
          {SETTING_GROUPS.map((group) => {
            const rows = group.fields
              .map((field) => settings.find((row) => row.key === field.key))
              .filter((row): row is SettingRow => Boolean(row))
            if (rows.length === 0) return null
            const isOpen = groupOpen[group.title] ?? false
            const groupId = `admin-group-${group.title.replace(/\s+/g, '-').toLowerCase()}`
            return (
              <div key={group.title}>
                <button
                  type="button"
                  className="admin-subheading admin-collapse__toggle"
                  aria-expanded={isOpen}
                  aria-controls={groupId}
                  onClick={() =>
                    setGroupOpen((prev) => ({ ...prev, [group.title]: !prev[group.title] }))
                  }
                >
                  <span>{group.title}</span>
                  <ChevronDown className="admin-collapse__chevron" aria-hidden="true" />
                </button>
                <div className="admin-list" id={groupId} hidden={!isOpen}>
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
