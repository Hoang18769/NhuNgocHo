import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { MessageSquare, RefreshCw } from 'lucide-react'
import { ScreenState } from '@/components/ScreenState'
import { friendlyDataError } from '@/lib/errors'
import { notifyError, notifySuccess } from '@/lib/notify'
import { formatVnd } from '@/lib/money'
import { formatDateTime } from '@/lib/datetime'
import { STATUS_LABELS, TYPE_LABELS } from '@/data/orders'
import {
  fetchCustomerDetail,
  setCustomerStatus,
  type AccountStatus,
  type CustomerDetail as Detail,
  type CustomerSummary,
} from '@/data/adminCustomers'

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  unverified: 'Chờ xác minh',
  verified: 'Đã xác minh',
  disputed: 'Tranh chấp',
}

type Props = {
  customerId: number
  summary: CustomerSummary | null
  resetting: boolean
  onClose: () => void
  /** Gọi sau khi lưu trạng thái/ghi chú để danh sách tải lại. */
  onChanged: () => void
  onResetPin: (customerId: number, name: string) => void
}

/**
 * FR-31: chi tiết khách trong A-09 — hồ sơ, trạng thái + ghi chú nội bộ, sổ địa
 * chỉ, đơn gần đây, nút mở hội thoại. Máy tính hiện cạnh danh sách; điện thoại
 * hiện thay danh sách (cùng route, nút quay lại).
 */
export function CustomerDetail({
  customerId,
  summary,
  resetting,
  onClose,
  onChanged,
  onResetPin,
}: Props) {
  const [detail, setDetail] = useState<Detail | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [status, setStatus] = useState<AccountStatus>('unverified')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setDetail(null)
    setLoadError(null)
    fetchCustomerDetail(customerId)
      .then((data) => {
        if (cancelled) return
        setDetail(data)
        setStatus(data.profile.account_status)
        setNote(data.profile.admin_note ?? '')
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setLoadError(friendlyDataError(err))
      })
    return () => {
      cancelled = true
    }
  }, [customerId, reloadKey])

  const state = loadError ? ('error' as const) : detail ? ('success' as const) : ('loading' as const)
  const name =
    detail?.profile.display_name ??
    summary?.display_name ??
    summary?.phone ??
    `Khách #${customerId}`

  async function onSaveStatus() {
    setSaveError(null)
    setSaving(true)
    try {
      await setCustomerStatus(customerId, status, note)
      notifySuccess('Đã lưu trạng thái và ghi chú.')
      setReloadKey((key) => key + 1)
      onChanged()
    } catch (err) {
      const msg = friendlyDataError(err)
      setSaveError(msg)
      notifyError(msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <aside className="admin-customer-detail" aria-label={`Chi tiết khách ${name}`}>
      <div className="admin-customer-detail__head">
        <button type="button" className="admin-chat-back" onClick={onClose}>
          ← Danh sách khách
        </button>
        <div className="admin-customer-detail__title">
          <h2>{name}</h2>
          <span className="admin-field__hint">{detail?.profile.phone ?? summary?.phone ?? 'Chưa có SĐT'}</span>
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label="Tải lại chi tiết khách"
          onClick={() => setReloadKey((key) => key + 1)}
        >
          <RefreshCw aria-hidden="true" />
        </button>
      </div>

      <ScreenState
        state={state}
        errorMessage={loadError ?? 'Không tải được chi tiết khách.'}
        onRetry={() => setReloadKey((key) => key + 1)}
      >
        {detail ? (
          <div className="admin-customer-detail__body">
            <section aria-label="Hồ sơ khách">
              <p className="admin-subheading">Hồ sơ</p>
              <dl className="admin-detail-list">
                <div><dt>Trạng thái</dt><dd>{ACCOUNT_STATUS_LABELS[detail.profile.account_status]}</dd></div>
                <div><dt>Điện thoại</dt><dd>{detail.profile.phone ?? '—'}</dd></div>
                {detail.profile.facebook_name ? (
                  <div><dt>Facebook</dt><dd>{detail.profile.facebook_name}</dd></div>
                ) : null}
                <div><dt>Tạo tài khoản</dt><dd>{formatDateTime(detail.profile.created_at)}</dd></div>
                <div>
                  <dt>Xác minh lúc</dt>
                  <dd>{detail.profile.verified_at ? formatDateTime(detail.profile.verified_at) : '—'}</dd>
                </div>
                <div><dt>Đơn hoàn tất</dt><dd>{summary?.completed_orders ?? 0}</dd></div>
                <div><dt>Tổng chi</dt><dd>{formatVnd(Number(summary?.total_spent ?? 0))}</dd></div>
              </dl>
            </section>

            <section aria-label="Trạng thái và ghi chú nội bộ">
              <p className="admin-subheading">Trạng thái và ghi chú nội bộ</p>
              <label className="admin-field">
                <span className="admin-field__label">Trạng thái xác minh</span>
                <select
                  className="admin-select"
                  value={status}
                  onChange={(event) => setStatus(event.target.value as AccountStatus)}
                >
                  <option value="unverified">Chờ xác minh</option>
                  <option value="verified">Đã xác minh</option>
                  <option value="disputed">Tranh chấp</option>
                </select>
              </label>
              <label className="admin-field">
                <span className="admin-field__label">Ghi chú nội bộ (khách không thấy)</span>
                <textarea
                  className="admin-input"
                  rows={3}
                  value={note}
                  placeholder="Để trống để giữ nguyên ghi chú cũ."
                  onChange={(event) => setNote(event.target.value)}
                />
              </label>
              {saveError ? <p className="admin-error">{saveError}</p> : null}
              <div className="admin-actions">
                <button
                  type="button"
                  className="button button--primary"
                  disabled={saving}
                  onClick={() => void onSaveStatus()}
                >
                  {saving ? 'Đang lưu…' : 'Lưu trạng thái'}
                </button>
                <button
                  type="button"
                  className="button button--secondary"
                  disabled={resetting}
                  onClick={() => onResetPin(customerId, name)}
                >
                  Đặt lại PIN
                </button>
                {detail.conversationId ? (
                  <Link className="button button--ghost" to={`/admin/chat?c=${detail.conversationId}`}>
                    <MessageSquare aria-hidden="true" /> Mở hội thoại
                  </Link>
                ) : (
                  <span className="admin-field__hint">Khách chưa có hội thoại.</span>
                )}
              </div>
            </section>

            <section aria-label="Sổ địa chỉ">
              <p className="admin-subheading">Sổ địa chỉ ({detail.addresses.length})</p>
              {detail.addresses.length === 0 ? (
                <p className="admin-field__hint">Khách chưa lưu địa chỉ nào.</p>
              ) : (
                <ul className="admin-detail-list admin-detail-list--stacked">
                  {detail.addresses.map((address) => (
                    <li key={address.id}>
                      <div className="admin-row__main">
                        <span className="admin-row__title">
                          {address.label ?? 'Địa chỉ'}
                          {address.is_default ? ' · Mặc định' : ''}
                        </span>
                        <span className="admin-row__meta">
                          {address.recipient_name} · {address.recipient_phone}
                        </span>
                        <span className="admin-field__hint">{address.address}</span>
                        {address.locate_note ? (
                          <span className="admin-field__hint">
                            Ghi chú tìm địa chỉ: {address.locate_note}
                          </span>
                        ) : null}
                        {address.last_delivery_fee != null ? (
                          <span className="admin-field__hint">
                            Phí giao lần trước: {formatVnd(address.last_delivery_fee)}
                            {address.last_fee_at ? ` · ${formatDateTime(address.last_fee_at)}` : ''}
                            {address.last_delivery_fee_note ? ` · ${address.last_delivery_fee_note}` : ''}
                          </span>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-label="Lịch sử đơn">
              <p className="admin-subheading">Đơn gần đây ({detail.orders.length})</p>
              {detail.orders.length === 0 ? (
                <p className="admin-field__hint">Khách chưa có đơn nào.</p>
              ) : (
                <div className="admin-list">
                  {detail.orders.map((order) => (
                    <Link key={order.id} to={`/admin/orders/${order.id}`} className="admin-row admin-row--link">
                      <div className="admin-row__main">
                        <span className="admin-row__title">#{order.code}</span>
                        <span className="admin-row__meta">
                          {TYPE_LABELS[order.type] ?? order.type} · {STATUS_LABELS[order.status] ?? order.status}
                        </span>
                      </div>
                      <div className="admin-row__aside">
                        <strong>{formatVnd(order.total)}</strong>
                        <span className="admin-field__hint">{formatDateTime(order.createdAt)}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : null}
      </ScreenState>
    </aside>
  )
}
