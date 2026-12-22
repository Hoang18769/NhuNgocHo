import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { friendlyDataError } from '@/lib/errors'
import { notifyError } from '@/lib/notify'
import { useDebounced } from '@/lib/useDebounced'
import { adminResetPin } from '@/data/resetPin'
import {
  fetchCustomers,
  setCustomerStatus,
  type AccountStatus,
  type CustomerSummary,
} from '@/data/adminCustomers'
import { CustomerDetail, ACCOUNT_STATUS_LABELS } from '@/features/admin/CustomerDetail'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { handleTabListKeyDown } from '@/features/admin/useDialogKeyboard'
import { formatVnd } from '@/lib/money'
import { formatDateTime } from '@/lib/datetime'

type Tab = 'all' | 'disputed'

/** A-09 — Khách (/admin/customers, chi tiết ở /admin/customers/:customerId). */
export function A09Customers() {
  // Truy vấn DB sau khi ô tìm kiếm đã debounce. Trạng thái tải suy ra từ
  // việc kết quả hiện tại có khớp tham số truy vấn mới nhất chưa.
  const { customerId } = useParams()
  const navigate = useNavigate()
  const [searchInput, setSearchInput] = useState('')
  const search = useDebounced(searchInput, 300)
  const [reloadKey, setReloadKey] = useState(0)
  const [actionError, setActionError] = useState<string | null>(null)
  const [rows, setRows] = useState<CustomerSummary[]>([])
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<{ key: string; message: string } | null>(null)
  const [resettingId, setResettingId] = useState<number | null>(null)
  /** PIN chỉ trả một lần; giữ ở đây để quán đọc rồi tự chép cho khách. */
  const [issuedPin, setIssuedPin] = useState<{ name: string; pin: string } | null>(null)
  const [tab, setTab] = useState<Tab>('all')
  /** Chi tiết khách nằm ở URL riêng nên F5 vẫn giữ, Back về danh sách tự nhiên. */
  const parsedId = customerId ? Number(customerId) : null
  const selectedId = parsedId && Number.isFinite(parsedId) ? parsedId : null

  const queryKey = `${search}|${reloadKey}`
  const currentError = loadError?.key === queryKey ? loadError.message : null
  const state = currentError
    ? ('error' as const)
    : loadedKey !== queryKey
      ? ('loading' as const)
      : rows.length === 0
        ? ('empty' as const)
        : ('success' as const)

  useEffect(() => {
    let cancelled = false
    fetchCustomers(search)
      .then((data) => {
        if (cancelled) return
        setRows(data)
        setLoadedKey(queryKey)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setLoadError({ key: queryKey, message: friendlyDataError(err) })
      })
    return () => {
      cancelled = true
    }
  }, [search, queryKey])

  const disputed = rows.filter((row) => row.account_status === 'disputed')
  const filtered = tab === 'disputed' ? disputed : rows
  const selectedSummary = rows.find((row) => row.customer_id === selectedId) ?? null
  const listState =
    state === 'success' && tab === 'disputed' && disputed.length === 0 ? ('empty' as const) : state

  function nameOf(row: CustomerSummary): string {
    return row.display_name ?? row.facebook_name ?? row.phone ?? `Khách #${row.customer_id}`
  }

  async function onChangeStatus(row: CustomerSummary, status: AccountStatus) {
    setActionError(null)
    try {
      await setCustomerStatus(row.customer_id, status)
      setReloadKey((key) => key + 1)
    } catch (err) {
      const msg = friendlyDataError(err)
      setActionError(msg)
      notifyError(msg)
    }
  }

  async function onResetPin(customerId: number, name: string) {
    const confirmed = window.confirm(
      `Đặt lại PIN cho ${name}? PIN hiện tại sẽ mất hiệu lực ngay và khách phải đổi PIN ở lần đăng nhập sau.`,
    )
    if (!confirmed) return

    setActionError(null)
    setIssuedPin(null)
    setResettingId(customerId)
    try {
      const result = await adminResetPin(customerId)
      setIssuedPin({ name, pin: result.pin })
      setReloadKey((key) => key + 1)
    } catch (err) {
      const msg = friendlyDataError(err)
      setActionError(msg)
      notifyError(msg)
    } finally {
      setResettingId(null)
    }
  }

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader>
        <span className="admin-field__hint">
          {filtered.length} khách{tab === 'disputed' ? ' đang tranh chấp' : ''}
        </span>
        <input
          className="admin-input admin-input--grow"
          placeholder="Tìm theo tên hoặc số điện thoại…"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && searchInput) {
              event.preventDefault()
              setSearchInput('')
            }
          }}
          aria-label="Tìm khách"
        />
      </AdminPageHeader>

      {actionError ? <p className="admin-error">{actionError}</p> : null}

      {issuedPin ? (
        <div className="admin-panel">
          <p className="admin-row__title">PIN mới của {issuedPin.name}</p>
          <p style={{ fontSize: '28px', letterSpacing: '6px', margin: '8px 0' }}>
            <strong>{issuedPin.pin}</strong>
          </p>
          <p className="admin-field__hint">
            Chỉ hiện một lần. Chép ngay rồi gửi khách; đóng trang là mất.
          </p>
          <div className="admin-actions">
            <button
              type="button"
              className="button button--secondary"
              onClick={() => void navigator.clipboard.writeText(issuedPin.pin)}
            >
              Chép PIN
            </button>
            <button
              type="button"
              className="button button--secondary"
              onClick={() =>
                void navigator.clipboard.writeText(
                  `Dạ quán Như Ngọc Hồ đã đặt lại mã PIN cho anh/chị: ${issuedPin.pin}. Anh/chị đăng nhập bằng số điện thoại và PIN này, sau đó đổi PIN mới trong mục Cài đặt nhé.`,
                )
              }
            >
              Chép tin nhắn
            </button>
            <button
              type="button"
              className="button button--ghost"
              onClick={() => setIssuedPin(null)}
            >
              Đã chép xong
            </button>
          </div>
        </div>
      ) : null}

      <div
        className="admin-toolbar admin-tabs"
        role="tablist"
        aria-label="Lọc khách"
        onKeyDown={handleTabListKeyDown}
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'all'}
          tabIndex={tab === 'all' ? 0 : -1}
          className={`admin-tab${tab === 'all' ? ' active' : ''}`}
          onClick={() => setTab('all')}
        >
          Tất cả ({rows.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'disputed'}
          tabIndex={tab === 'disputed' ? 0 : -1}
          className={`admin-tab${tab === 'disputed' ? ' active' : ''}`}
          onClick={() => setTab('disputed')}
        >
          Tranh chấp ({disputed.length})
        </button>
      </div>

      <div className="admin-customers-layout" data-view={selectedId ? 'detail' : 'list'}>
        <div className="admin-customers-list">
          <ScreenState
            state={listState}
            errorMessage={currentError ?? 'Không tải được khách.'}
            onRetry={() => setReloadKey((key) => key + 1)}
            emptyTitle={tab === 'disputed' ? 'Không có khách tranh chấp' : 'Chưa có khách đăng ký'}
            emptyDescription={
              tab === 'disputed'
                ? 'Khách bị đánh dấu tranh chấp sẽ hiện ở đây để quán xử lý.'
                : 'Khách đăng ký bằng số điện thoại sẽ hiện ở đây.'
            }
          >
            <div className="admin-table-wrap admin-customers-table">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Tên</th>
                    <th>Số điện thoại</th>
                    <th>Trạng thái</th>
                    <th>Đơn hoàn tất</th>
                    <th>Tổng chi</th>
                    <th>Đơn gần nhất</th>
                    <th className="admin-cell--actions">Đổi trạng thái</th>
                    <th className="admin-cell--actions">PIN</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr key={row.customer_id}>
                      <td>
                        <button
                          type="button"
                          className="admin-link-button"
                          onClick={() => navigate(`/admin/customers/${row.customer_id}`)}
                        >
                          {nameOf(row)}
                        </button>
                      </td>
                      <td>{row.phone ?? '—'}</td>
                      <td>{ACCOUNT_STATUS_LABELS[row.account_status]}</td>
                      <td>{row.completed_orders ?? 0}</td>
                      <td>{formatVnd(row.total_spent ?? 0)}</td>
                      <td>{row.last_order_at ? formatDateTime(row.last_order_at) : '—'}</td>
                      <td className="admin-cell--actions">
                        <select
                          className="admin-select"
                          value={row.account_status}
                          onChange={(event) =>
                            void onChangeStatus(row, event.target.value as AccountStatus)
                          }
                          aria-label={`Trạng thái của ${nameOf(row)}`}
                        >
                          <option value="unverified">Chờ xác minh</option>
                          <option value="verified">Đã xác minh</option>
                          <option value="disputed">Tranh chấp</option>
                        </select>
                      </td>
                      <td className="admin-cell--actions">
                        <button
                          type="button"
                          className="button button--secondary"
                          disabled={resettingId === row.customer_id}
                          onClick={() => void onResetPin(row.customer_id, nameOf(row))}
                        >
                          Đặt lại PIN
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="admin-mobile-records admin-customer-records">
              {filtered.map((row) => {
                const name = nameOf(row)
                return (
                  <article className="admin-mobile-record" key={row.customer_id}>
                    <div className="admin-mobile-record__header">
                      <div className="admin-mobile-record__identity">
                        <button
                          type="button"
                          className="admin-link-button admin-mobile-record__title"
                          onClick={() => navigate(`/admin/customers/${row.customer_id}`)}
                        >
                          {name}
                        </button>
                        <span>{row.phone ?? 'Chưa có số điện thoại'}</span>
                      </div>
                      <span className="admin-badge admin-badge--readonly">
                        {ACCOUNT_STATUS_LABELS[row.account_status]}
                      </span>
                    </div>
                    <dl className="admin-mobile-record__details">
                      <div><dt>Đơn hoàn tất</dt><dd>{row.completed_orders ?? 0}</dd></div>
                      <div><dt>Tổng chi</dt><dd>{formatVnd(row.total_spent ?? 0)}</dd></div>
                      <div>
                        <dt>Đơn gần nhất</dt>
                        <dd>{row.last_order_at ? formatDateTime(row.last_order_at) : '—'}</dd>
                      </div>
                    </dl>
                    <div className="admin-mobile-record__actions">
                      <label className="admin-field">
                        <span className="admin-field__label">Trạng thái tài khoản</span>
                        <select
                          className="admin-select"
                          value={row.account_status}
                          onChange={(event) =>
                            void onChangeStatus(row, event.target.value as AccountStatus)
                          }
                          aria-label={`Trạng thái của ${name}`}
                        >
                          <option value="unverified">Chờ xác minh</option>
                          <option value="verified">Đã xác minh</option>
                          <option value="disputed">Tranh chấp</option>
                        </select>
                      </label>
                      <button
                        type="button"
                        className="button button--secondary"
                        disabled={resettingId === row.customer_id}
                        onClick={() => void onResetPin(row.customer_id, name)}
                      >
                        Đặt lại PIN
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          </ScreenState>
        </div>

        <div className="admin-customers-side">
          {selectedId ? (
            <CustomerDetail
              key={`${selectedId}-${reloadKey}`}
              customerId={selectedId}
              summary={selectedSummary}
              resetting={resettingId === selectedId}
              onClose={() => navigate('/admin/customers')}
              onChanged={() => setReloadKey((key) => key + 1)}
              onResetPin={(id, name) => void onResetPin(id, name)}
            />
          ) : (
            <p className="admin-field__hint">Chọn một khách để xem chi tiết.</p>
          )}
        </div>
      </div>
    </section>
  )
}
