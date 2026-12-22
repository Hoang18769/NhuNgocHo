import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { friendlyDataError } from '@/lib/errors'
import { notifyError } from '@/lib/notify'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { useDialogKeyboard } from '@/features/admin/useDialogKeyboard'
import {
  createCategory,
  deleteCategory,
  fetchCategoriesWithCounts,
  saveCategoryOrder,
  updateCategory,
} from '@/data/menuAdmin'
import type { Category, CategoryKind } from '@/data/menuAdmin'

type Row = Category & { productCount: number; groupCount: number }

type Editing = { mode: 'new' } | { mode: 'edit'; row: Row }

type Draft = {
  name: string
  kind: CategoryKind
  is_active: boolean
}

/** A-05 — Danh mục (/admin/categories). */
export function A05Categories() {
  const [state, setState] = useState<'loading' | 'error' | 'empty' | 'success'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [reloadKey, setReloadKey] = useState(0)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchCategoriesWithCounts()
      .then((data) => {
        if (cancelled) return
        setRows(data)
        setState(data.length === 0 ? 'empty' : 'success')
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

  async function move(index: number, delta: -1 | 1) {
    const target = index + delta
    if (target < 0 || target >= rows.length) return
    const next = [...rows]
    const a = next[index]
    const b = next[target]
    if (!a || !b) return
    next[index] = b
    next[target] = a
    setRows(next)
    setBusy(true)
    try {
      await saveCategoryOrder(next.map((row, i) => ({ id: row.id, sort_order: i + 1 })))
    } catch (err) {
      { const msg = friendlyDataError(err); setActionError(msg); notifyError(msg) }
      setReloadKey((key) => key + 1)
    } finally {
      setBusy(false)
    }
  }

  async function toggleActive(row: Row) {
    setActionError(null)
    try {
      await updateCategory(row.id, { is_active: !row.is_active })
      setReloadKey((key) => key + 1)
    } catch (err) {
      { const msg = friendlyDataError(err); setActionError(msg); notifyError(msg) }
    }
  }

  async function remove(row: Row) {
    if (row.productCount > 0) {
      const msg = `“${row.name}” còn ${row.productCount} món. Chuyển hoặc ngừng bán các món đó trước khi xoá.`
      setActionError(msg)
      notifyError(msg)
      return
    }
    if (!window.confirm(`Xoá danh mục “${row.name}”?`)) return
    setActionError(null)
    try {
      await deleteCategory(row.id)
      setReloadKey((key) => key + 1)
    } catch (err) {
      { const msg = friendlyDataError(err); setActionError(msg); notifyError(msg) }
    }
  }

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader
        actions={
          <>
            <Link to="/admin/variants" className="button button--secondary">
              Nhóm lựa chọn chung
            </Link>
            <button
              type="button"
              className="button button--primary"
              onClick={() => setEditing({ mode: 'new' })}
            >
              + Thêm danh mục
            </button>
          </>
        }
      />

        {actionError ? <p className="admin-error">{actionError}</p> : null}

        <ScreenState
          state={state}
          errorMessage={error ?? 'Không tải được danh mục.'}
          onRetry={() => setReloadKey((key) => key + 1)}
          emptyTitle="Chưa có danh mục"
          emptyAction={
            <button
              type="button"
              className="button button--primary"
              onClick={() => setEditing({ mode: 'new' })}
            >
              + Thêm danh mục
            </button>
          }
        >
          <div className="admin-list">
            {rows.map((row, index) => (
              <div
                className={row.is_active ? 'admin-row admin-category-row' : 'admin-row admin-row--muted admin-category-row'}
                key={row.id}
              >
                <div className="admin-row__actions">
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={() => void move(index, -1)}
                    disabled={busy || index === 0}
                    aria-label="Đưa lên"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={() => void move(index, 1)}
                    disabled={busy || index === rows.length - 1}
                    aria-label="Đưa xuống"
                  >
                    ↓
                  </button>
                </div>
                <div className="admin-row__main">
                  <span className="admin-row__title">
                    {row.name}
                    {row.kind === 'topping' ? ' · topping' : ''}
                  </span>
                  <span className="admin-row__meta">
                    {row.productCount} món
                    {row.groupCount > 0 ? ` · ${row.groupCount} nhóm chung` : ''} ·{' '}
                    {row.is_active ? 'Đang hiện' : 'Đang ẩn'}
                  </span>
                </div>
                <div className="admin-row__actions">
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={() => setEditing({ mode: 'edit', row })}
                  >
                    Sửa
                  </button>
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={() => void toggleActive(row)}
                  >
                    {row.is_active ? 'Ẩn' : 'Hiện'}
                  </button>
                  <button
                    type="button"
                    className="button button--ghost"
                    onClick={() => void remove(row)}
                  >
                    Xoá
                  </button>
                </div>
              </div>
            ))}
          </div>
        </ScreenState>

      {editing ? (
        <CategoryForm
          row={editing.mode === 'edit' ? editing.row : undefined}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            setReloadKey((key) => key + 1)
          }}
        />
      ) : null}
    </section>
  )
}

function CategoryForm({
  row,
  onClose,
  onSaved,
}: {
  row?: Row
  onClose: () => void
  onSaved: () => void
}) {
  const [draft, setDraft] = useState<Draft>({
    name: row?.name ?? '',
    kind: row?.kind ?? 'normal',
    is_active: row?.is_active ?? true,
  })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const dialogRef = useRef<HTMLFormElement>(null)
  useDialogKeyboard({ open: true, onClose, containerRef: dialogRef })

  async function onSave() {
    if (!draft.name.trim()) {
      setError('Nhập tên danh mục.')
      return
    }
    setError(null)
    setSaving(true)
    try {
      if (row) {
        await updateCategory(row.id, {
          name: draft.name.trim(),
          kind: draft.kind,
          is_active: draft.is_active,
        })
      } else {
        await createCategory({
          name: draft.name.trim(),
          kind: draft.kind,
          is_active: draft.is_active,
          sort_order: 0,
        })
      }
      onSaved()
    } catch (err) {
      setError(friendlyDataError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="admin-dialog-overlay" role="dialog" aria-modal="true" aria-label="Danh mục">
      <form
        ref={dialogRef}
        className="admin-dialog"
        onSubmit={(event) => {
          event.preventDefault()
          void onSave()
        }}
        noValidate
      >
        <h2 className="admin-dialog__title">{row ? 'Sửa danh mục' : 'Thêm danh mục'}</h2>

        <div className="admin-form-grid">
          <div className="admin-field admin-form-grid__full">
            <label className="admin-field__label" htmlFor="cat-name">
              Tên danh mục
            </label>
            <input
              id="cat-name"
              className="admin-input"
              value={draft.name}
              onChange={(event) => setDraft((prev) => ({ ...prev, name: event.target.value }))}
              autoFocus
            />
          </div>
          <div className="admin-field">
            <label className="admin-field__label" htmlFor="cat-kind">
              Loại
            </label>
            <select
              id="cat-kind"
              className="admin-select"
              value={draft.kind}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, kind: event.target.value as CategoryKind }))
              }
            >
              <option value="normal">Món thường</option>
              <option value="topping">Topping</option>
            </select>
          </div>
          <div className="admin-field">
            <span className="admin-field__label">Tuỳ chọn</span>
            <label className="admin-checkbox">
              <input
                type="checkbox"
                checked={draft.is_active}
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, is_active: event.target.checked }))
                }
              />
              Đang hiện trên menu
            </label>
          </div>
        </div>

        {error ? <p className="admin-error">{error}</p> : null}

        <div className="admin-dialog__footer">
          <button type="button" className="button button--ghost" onClick={onClose} disabled={saving}>
            Huỷ
          </button>
          <button
            type="submit"
            className="button button--primary"
            disabled={saving}
          >
            {saving ? 'Đang lưu…' : 'Lưu'}
          </button>
        </div>
      </form>
    </div>
  )
}
