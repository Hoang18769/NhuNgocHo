import { useRef, useState } from 'react'
import type { AdminTableDef } from '@/data/adminCatalog'
import { updateRow, type RowRecord } from '@/data/adminTables'
import { useDialogKeyboard } from '@/features/admin/useDialogKeyboard'

type FieldKind = 'boolean' | 'number' | 'json' | 'text'

function kindOf(value: unknown): FieldKind {
  if (typeof value === 'boolean') return 'boolean'
  if (typeof value === 'number') return 'number'
  if (value !== null && typeof value === 'object') return 'json'
  return 'text'
}

function parseValue(kind: FieldKind, raw: string): unknown {
  if (kind === 'number') {
    const value = Number(raw)
    if (raw.trim() === '' || Number.isNaN(value)) throw new Error('Giá trị phải là số.')
    return value
  }
  if (kind === 'json') {
    try {
      return JSON.parse(raw) as unknown
    } catch {
      throw new Error('JSON không hợp lệ.')
    }
  }
  return raw
}

function keyOf(def: AdminTableDef, row: RowRecord): RowRecord {
  const pk = def.pk ?? ['id']
  return Object.fromEntries(pk.map((column) => [column, row[column]]))
}

/**
 * Sửa một dòng của bảng menu/cấu hình. Chỉ ghi cột đã đổi.
 * Không có chức năng xoá (S-12) và không có chức năng thêm dòng.
 */
export function RowEditor({
  table,
  row,
  onClose,
  onSaved,
}: {
  table: AdminTableDef
  row: RowRecord
  onClose: () => void
  onSaved: () => void
}) {
  const columns = Object.keys(row).filter((column) => !(table.pk ?? ['id']).includes(column))
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      columns.map((column) => {
        const value = row[column]
        if (value !== null && typeof value === 'object') {
          return [column, JSON.stringify(value, null, 2)]
        }
        return [column, value === null || value === undefined ? '' : String(value)]
      }),
    ),
  )
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const dialogRef = useRef<HTMLFormElement>(null)
  useDialogKeyboard({ open: true, onClose, containerRef: dialogRef })

  async function onSave() {
    setError(null)
    setSaving(true)
    try {
      const patch: RowRecord = {}
      for (const column of columns) {
        const kind = kindOf(row[column])
        const next = parseValue(kind, drafts[column] ?? '')
        if (next !== row[column]) patch[column] = next
      }
      if (Object.keys(patch).length === 0) {
        onClose()
        return
      }
      await updateRow(table.name, keyOf(table, row), patch)
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      ref={dialogRef}
      className="admin-panel"
      role="dialog"
      aria-label={`Sửa ${table.label}`}
      onSubmit={(event) => {
        event.preventDefault()
        void onSave()
      }}
      noValidate
    >
      <p className="admin-panel__title">Sửa {table.label}</p>
      <p className="admin-field__hint">
        Khoá: {Object.entries(keyOf(table, row)).map(([k, v]) => `${k}=${String(v)}`).join(' · ')}
      </p>

      {columns.map((column) => {
        const kind = kindOf(row[column])
        const id = `field-${column}`
        return (
          <div className="admin-field" key={column}>
            <label className="admin-field__label" htmlFor={id}>
              {column}
            </label>
            {kind === 'boolean' ? (
              <input
                id={id}
                type="checkbox"
                checked={drafts[column] === 'true'}
                onChange={(event) =>
                  setDrafts((prev) => ({ ...prev, [column]: String(event.target.checked) }))
                }
              />
            ) : kind === 'json' ? (
              <textarea
                id={id}
                className="admin-textarea"
                value={drafts[column]}
                onChange={(event) =>
                  setDrafts((prev) => ({ ...prev, [column]: event.target.value }))
                }
              />
            ) : (
              <input
                id={id}
                className="admin-input"
                type={kind === 'number' ? 'number' : 'text'}
                value={drafts[column]}
                onChange={(event) =>
                  setDrafts((prev) => ({ ...prev, [column]: event.target.value }))
                }
              />
            )}
          </div>
        )
      })}

      {error ? <p className="admin-error">{error}</p> : null}

      <div className="admin-actions">
        <button type="submit" className="button button--primary" disabled={saving}>
          {saving ? 'Đang lưu…' : 'Lưu'}
        </button>
        <button type="button" className="button button--ghost" onClick={onClose} disabled={saving}>
          Huỷ
        </button>
      </div>
    </form>
  )
}
