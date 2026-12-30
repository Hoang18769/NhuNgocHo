import { useCallback, useEffect, useState } from 'react'
import { saveBlob } from '@/lib/adminApp'
import { friendlyDataError } from '@/lib/errors'
import { notifyError, notifySuccess } from '@/lib/notify'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { ADMIN_TABLES, DEFAULT_TABLE, findTable } from '@/data/adminCatalog'
import {
  PAGE_SIZE,
  fetchAllRows,
  fetchTablePage,
  type RowRecord,
} from '@/data/adminTables'
import { formatVnd } from '@/lib/money'
import { RowEditor } from '@/features/admin/RowEditor'

/** Cột tiền của schema: hiển thị VND thay vì số trần. */
const MONEY_COLUMNS = new Set([
  'base_price',
  'price_delta',
  'total',
  'subtotal',
  'line_total',
  'unit_price',
  'amount',
  'delivery_fee',
  'adjustment_amount',
  'total_spent',
  'last_delivery_fee',
])

function renderCell(column: string, value: unknown) {
  if (value === null || value === undefined) return <span className="admin-muted">—</span>
  if (typeof value === 'boolean') return value ? 'Có' : 'Không'
  if (typeof value === 'number' && MONEY_COLUMNS.has(column)) return formatVnd(value)
  if (typeof value === 'object') {
    return <span className="admin-cell--json">{JSON.stringify(value)}</span>
  }
  return String(value)
}

function columnsOf(rows: RowRecord[]): string[] {
  const seen = new Set<string>()
  for (const row of rows) {
    for (const column of Object.keys(row)) seen.add(column)
  }
  return [...seen]
}

function toCsv(rows: RowRecord[]): string {
  if (rows.length === 0) return ''
  const columns = columnsOf(rows)
  const escape = (value: unknown): string => {
    if (value === null || value === undefined) return ''
    const text = typeof value === 'object' ? JSON.stringify(value) : String(value)
    return `"${text.replace(/"/g, '""')}"`
  }
  const lines = [
    columns.map((column) => escape(column)).join(','),
    ...rows.map((row) => columns.map((column) => escape(row[column])).join(',')),
  ]
  return lines.join('\n')
}

async function downloadCsv(table: string, rows: RowRecord[]) {
  const blob = new Blob(['\uFEFF' + toCsv(rows)], { type: 'text/csv;charset=utf-8' })
  const fileName = `${table}.csv`
  const outcome = await saveBlob(blob, fileName)
  if (outcome === 'native') notifySuccess(`Đã lưu ${fileName} vào thư mục Download/NhuNgocHo.`)
}

/**
 * Trang CSDL quản trị (ngoài spec, ngoài điều hướng).
 * Xem/tìm/xuất mọi bảng; chỉ sửa bảng menu và cấu hình.
 */
export function A14Database() {
  const params = useParams<{ table?: string }>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const tableName = params.table ?? DEFAULT_TABLE
  const definition = findTable(tableName)
  const editable = definition?.editable === true

  const offset = Number(searchParams.get('offset') ?? '0')
  const search = searchParams.get('q') ?? ''

  const [result, setResult] = useState<{ key: string; rows: RowRecord[]; total: number } | null>(
    null,
  )
  const [loadError, setLoadError] = useState<{ key: string; message: string } | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [editing, setEditing] = useState<RowRecord | null>(null)
  const [searchDraft, setSearchDraft] = useState(search)

  const requestKey = `${tableName}|${offset}|${search}|${reloadKey}`

  useEffect(() => {
    if (!definition) return
    let cancelled = false
    const orderBy = definition.pk?.[0]
    fetchTablePage(tableName, { offset, search, orderBy })
      .then((page) => {
        if (!cancelled) setResult({ key: requestKey, rows: page.rows, total: page.total })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setLoadError({
          key: requestKey,
          message: friendlyDataError(err),
        })
      })
    return () => {
      cancelled = true
    }
  }, [definition, tableName, offset, search, reloadKey, requestKey])

  const currentResult = result?.key === requestKey ? result : null
  const currentError = loadError?.key === requestKey ? loadError.message : null
  const rows = currentResult?.rows ?? []
  const total = currentResult?.total ?? 0

  const state = !definition
    ? 'error'
    : currentError
      ? 'error'
      : !currentResult
        ? 'loading'
        : rows.length === 0
          ? 'empty'
          : 'success'
  const errorMessage = !definition ? `Không rõ bảng "${tableName}".` : currentError

  const setQuery = useCallback(
    (next: { q?: string; offset?: string }) => {
      const merged = new URLSearchParams(searchParams)
      for (const [key, value] of Object.entries(next)) {
        if (value === undefined || value === '') merged.delete(key)
        else merged.set(key, value)
      }
      setSearchParams(merged, { replace: true })
    },
    [searchParams, setSearchParams],
  )

  const columns = columnsOf(rows)
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const pageIndex = Math.floor(offset / PAGE_SIZE)

  const onExport = useCallback(async () => {
    setActionError(null)
    try {
      const all = await fetchAllRows(tableName)
      await downloadCsv(tableName, all)
    } catch (err) {
      { const msg = friendlyDataError(err); setActionError(msg); notifyError(msg) }
    }
  }, [tableName])

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader
        actions={
          <>
            <span
              className={
                editable ? 'admin-badge admin-badge--editable' : 'admin-badge admin-badge--readonly'
              }
            >
              {editable ? 'Sửa được' : 'Chỉ đọc'}
            </span>
            <button type="button" className="button button--secondary" onClick={onExport}>
              Xuất CSV
            </button>
          </>
        }
      >
        <div className="admin-database-toolbar">
        <select
          className="admin-select"
          value={tableName}
          onChange={(event) => {
            setEditing(null)
            setSearchDraft('')
            navigate(`/admin/database/${event.target.value}`)
          }}
          aria-label="Chọn bảng"
        >
          {ADMIN_TABLES.map((table) => (
            <option key={table.name} value={table.name}>
              {table.group} — {table.label}
            </option>
          ))}
        </select>
        <span className="admin-field__hint">
          {definition?.label ?? tableName} · {total} dòng
        </span>
        <form
          className="admin-database-search"
          onSubmit={(event) => {
            event.preventDefault()
            setQuery({ q: searchDraft, offset: '' })
          }}
        >
          <input
            className="admin-input admin-input--grow"
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && searchDraft) {
                event.preventDefault()
                setSearchDraft('')
                setQuery({ q: '', offset: '' })
              }
            }}
            placeholder="Tìm theo chữ…"
            aria-label="Tìm trong bảng"
          />
          <button type="submit" className="button button--secondary">
            Tìm
          </button>
          {search ? (
            <button
              type="button"
              className="button button--ghost"
              onClick={() => {
                setSearchDraft('')
                setQuery({ q: '', offset: '' })
              }}
            >
              Bỏ lọc
            </button>
          ) : null}
        </form>
        </div>
      </AdminPageHeader>

      <div className="admin-panel">
        {editable ? null : (
          <p className="admin-field__hint">
            Bảng đơn, khách và chat chỉ đọc để giữ đúng luồng RPC (E-13, S-12).
          </p>
        )}

          {actionError ? <p className="admin-error">{actionError}</p> : null}

          {errorMessage ? (
            <ScreenState
              state="error"
              errorMessage={errorMessage}
              onRetry={() => {
                setActionError(null)
                setReloadKey((key) => key + 1)
              }}
            />
          ) : (
            <ScreenState
              state={state}
              emptyTitle="Bảng đang trống"
              emptyDescription="Chưa có dòng nào khớp bộ lọc."
            >
            <div className="admin-table-wrap admin-database-table">
              <table className="admin-table">
                <thead>
                  <tr>
                    {editable ? <th className="admin-cell--actions">Sửa</th> : null}
                    {columns.map((column) => (
                      <th key={column} scope="col">
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => (
                    <tr key={index}>
                      {editable ? (
                        <td className="admin-cell--actions">
                          <button
                            type="button"
                            className="button button--secondary"
                            onClick={() => setEditing(row)}
                          >
                            Sửa
                          </button>
                        </td>
                      ) : null}
                      {columns.map((column) => (
                        <td key={column}>{renderCell(column, row[column])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="admin-mobile-records admin-database-records">
              {rows.map((row, index) => (
                <article className="admin-mobile-record" key={index}>
                  {editable ? (
                    <button
                      type="button"
                      className="button button--secondary admin-mobile-record__edit"
                      onClick={() => setEditing(row)}
                    >
                      Sửa dòng
                    </button>
                  ) : null}
                  <dl className="admin-mobile-record__details admin-database-record__details">
                    {columns.map((column) => (
                      <div key={column}>
                        <dt>{column}</dt>
                        <dd>{renderCell(column, row[column])}</dd>
                      </div>
                    ))}
                  </dl>
                </article>
              ))}
            </div>

            {pageCount > 1 ? (
              <div className="admin-toolbar">
                <button
                  type="button"
                  className="button button--secondary"
                  disabled={pageIndex <= 0}
                  onClick={() => setQuery({ offset: String(Math.max(0, offset - PAGE_SIZE)) })}
                >
                  Trang trước
                </button>
                <span className="admin-field__hint">
                  Trang {pageIndex + 1} / {pageCount}
                </span>
                <button
                  type="button"
                  className="button button--secondary"
                  disabled={pageIndex >= pageCount - 1}
                  onClick={() => setQuery({ offset: String(offset + PAGE_SIZE) })}
                >
                  Trang sau
                </button>
              </div>
            ) : null}
            </ScreenState>
          )}
      </div>

      {editable && editing && definition ? (
        <RowEditor
          table={definition}
          row={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            setReloadKey((key) => key + 1)
          }}
        />
      ) : null}

      <p className="admin-field__hint">
        Trang này ngoài spec. Đổi trạng thái đơn vẫn phải qua RPC ở A-02 ·{' '}
        <Link to="/admin">về hàng đợi đơn</Link>
      </p>
    </section>
  )
}
