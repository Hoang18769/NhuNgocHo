import { useEffect, useState } from 'react'
import { friendlyDataError } from '@/lib/errors'
import { notifyError } from '@/lib/notify'
import { useDebounced } from '@/lib/useDebounced'
import { adminResetPin } from '@/data/resetPin'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { supabase } from '@/lib/supabase'
import { formatVnd } from '@/lib/money'
import { formatDateTime } from '@/lib/datetime'
import type { Database } from '@/types/database'

type Summary = Database['public']['Views']['v_customer_summary']['Row']
type AccountStatus = Database['public']['Enums']['account_status']

const STATUS_LABELS: Record<AccountStatus, string> = {
  unverified: 'Chờ xác minh',
  verified: 'Đã xác minh',
  disputed: 'Tranh chấp',
}

async function fetchCustomers(search: string): Promise<Summary[]> {
  let request = supabase
    .from('v_customer_summary')
    .select('*')
    .order('last_order_at', { ascending: false, nullsFirst: false })
  const needle = search.trim()
  if (needle) {
    const safe = needle.replace(/[%,()]/g, ' ')
    request = request.or(`display_name.ilike.%${safe}%,phone.ilike.%${safe}%`)
  }
  const { data, error } = await request.limit(300)
  if (error) throw new Error(error.message)
  return data ?? []
}

async function setAccountStatus(id: number, status: AccountStatus): Promise<void> {
  // R-21 admin_set_account_status chưa có trong DB (xem workbook mục 5, việc 8).
  // Trong lúc chờ, ghi thẳng cột qua RLS admin_all; vẫn giữ đúng 3 trạng thái của spec §2.7.
  const { error } = await supabase
    .from('customers')
    .update({ account_status: status })
    .eq('id', id)
  if (error) throw new Error(error.message)
}

/** A-09 — Khách (/admin/customers). */
export function A09Customers() {
  // Truy vấn DB sau khi ô tìm kiếm đã debounce. Trạng thái tải suy ra từ
  // việc kết quả hiện tại có khớp tham số truy vấn mới nhất chưa.
  const [searchInput, setSearchInput] = useState('')
  const search = useDebounced(searchInput, 300)
  const [reloadKey, setReloadKey] = useState(0)
  const [actionError, setActionError] = useState<string | null>(null)
  const [rows, setRows] = useState<Summary[]>([])
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<{ key: string; message: string } | null>(null)
  const [resettingId, setResettingId] = useState<number | null>(null)
  /** PIN chỉ trả một lần; giữ ở đây để quán đọc rồi tự chép cho khách. */
  const [issuedPin, setIssuedPin] = useState<{ name: string; pin: string } | null>(null)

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

  const filtered = rows

  async function onChangeStatus(row: Summary, status: AccountStatus) {
    setActionError(null)
    try {
      await setAccountStatus(row.customer_id, status)
      setReloadKey((key) => key + 1)
    } catch (err) {
      { const msg = friendlyDataError(err); setActionError(msg); notifyError(msg) }
    }
  }

  async function onResetPin(row: Summary) {
    const name = row.display_name ?? row.phone ?? `khách #${row.customer_id}`
    const confirmed = window.confirm(
      `Đặt lại PIN cho ${name}? PIN hiện tại sẽ mất hiệu lực ngay và khách phải đổi PIN ở lần đăng nhập sau.`,
    )
    if (!confirmed) return

    setActionError(null)
    setIssuedPin(null)
    setResettingId(row.customer_id)
    try {
      const result = await adminResetPin(row.customer_id)
      setIssuedPin({ name, pin: result.pin })
      setReloadKey((key) => key + 1)
    } catch (err) {
      { const msg = friendlyDataError(err); setActionError(msg); notifyError(msg) }
    } finally {
      setResettingId(null)
    }
  }

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader>
        <span className="admin-field__hint">{filtered.length} khách</span>
        <input
          className="admin-input admin-input--grow"
          placeholder="Tìm theo tên hoặc số điện thoại…"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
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
                className="button button--ghost"
                onClick={() => setIssuedPin(null)}
              >
                Đã chép xong
              </button>
            </div>
          </div>
        ) : null}

        <ScreenState
          state={state}
          errorMessage={currentError ?? 'Không tải được khách.'}
          onRetry={() => setReloadKey((key) => key + 1)}
          emptyTitle="Chưa có khách đăng ký"
          emptyDescription="Khách đăng ký bằng số điện thoại sẽ hiện ở đây."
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
                    <td>{row.display_name ?? row.facebook_name ?? '—'}</td>
                    <td>{row.phone ?? '—'}</td>
                    <td>{STATUS_LABELS[row.account_status]}</td>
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
                        aria-label={`Trạng thái của ${row.display_name ?? row.phone ?? row.customer_id}`}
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
                        onClick={() => void onResetPin(row)}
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
              const name = row.display_name ?? row.facebook_name ?? `Khách #${row.customer_id}`
              return (
                <article className="admin-mobile-record" key={row.customer_id}>
                  <div className="admin-mobile-record__header">
                    <div className="admin-mobile-record__identity">
                      <h3 className="admin-mobile-record__title">{name}</h3>
                      <span>{row.phone ?? 'Chưa có số điện thoại'}</span>
                    </div>
                    <span className="admin-badge admin-badge--readonly">{STATUS_LABELS[row.account_status]}</span>
                  </div>
                  <dl className="admin-mobile-record__details">
                    <div><dt>Đơn hoàn tất</dt><dd>{row.completed_orders ?? 0}</dd></div>
                    <div><dt>Tổng chi</dt><dd>{formatVnd(row.total_spent ?? 0)}</dd></div>
                    <div><dt>Đơn gần nhất</dt><dd>{row.last_order_at ? formatDateTime(row.last_order_at) : '—'}</dd></div>
                  </dl>
                  <div className="admin-mobile-record__actions">
                    <label className="admin-field">
                      <span className="admin-field__label">Trạng thái tài khoản</span>
                      <select
                        className="admin-select"
                        value={row.account_status}
                        onChange={(event) => void onChangeStatus(row, event.target.value as AccountStatus)}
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
                      onClick={() => void onResetPin(row)}
                    >
                      Đặt lại PIN
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </ScreenState>
    </section>
  )
}
