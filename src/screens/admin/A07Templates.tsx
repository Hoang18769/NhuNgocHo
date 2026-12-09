import { useEffect, useMemo, useState } from 'react'
import { friendlyDataError } from '@/lib/errors'
import { notifyError } from '@/lib/notify'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { deleteTemplate, fetchAdminMenu } from '@/data/menuAdmin'
import type {
  AdminMenuData,
  ChoiceDraft,
  TemplateDraft,
  VariantTemplate,
  VariantTemplateChoice,
} from '@/data/menuAdmin'
import { TemplateForm } from '@/features/admin/TemplateForm'

type Editing =
  | { mode: 'new' }
  | { mode: 'edit'; id: number; draft: TemplateDraft }

/** A-07 — Mẫu variant (/admin/templates). */
export function A07Templates() {
  const [state, setState] = useState<'loading' | 'error' | 'empty' | 'success'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<AdminMenuData | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchAdminMenu()
      .then((menu) => {
        if (cancelled) return
        setData(menu)
        setState(menu.templates.length === 0 ? 'empty' : 'success')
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

  const templates = data?.templates ?? []
  const templateChoices = data?.templateChoices

  const choicesByTemplate = useMemo(() => {
    const map = new Map<number, VariantTemplateChoice[]>()
    for (const choice of templateChoices ?? []) {
      const list = map.get(choice.template_id) ?? []
      list.push(choice)
      map.set(choice.template_id, list)
    }
    return map
  }, [templateChoices])

  function startEdit(template: VariantTemplate, choices: VariantTemplateChoice[]) {
    const drafts: ChoiceDraft[] = choices.map((choice) => ({
      id: choice.id,
      name: choice.name,
      price_delta: choice.price_delta,
      is_default: choice.is_default,
      is_available: true,
    }))
    setEditing({
      mode: 'edit',
      id: template.id,
      draft: {
        name: template.name,
        group_name: template.group_name,
        min_select: template.min_select,
        max_select: template.max_select,
        choices: drafts,
      },
    })
  }

  async function onDelete(template: VariantTemplate) {
    if (!window.confirm(`Xoá mẫu "${template.name}"? Thao tác không hoàn tác được.`)) return
    setActionError(null)
    try {
      await deleteTemplate(template.id)
      setReloadKey((key) => key + 1)
    } catch (err) {
      { const msg = friendlyDataError(err); setActionError(msg); notifyError(msg) }
    }
  }

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader
        actions={
          <button
            type="button"
            className="button button--primary"
            onClick={() => setEditing({ mode: 'new' })}
          >
            + Thêm mẫu
          </button>
        }
      >
        <span className="admin-field__hint">
          Áp mẫu vào món là sao chép dữ liệu, không liên kết lâu dài với món.
        </span>
      </AdminPageHeader>

        {actionError ? <p className="admin-error">{actionError}</p> : null}

        <ScreenState
          state={state}
          errorMessage={error ?? 'Không tải được dữ liệu.'}
          onRetry={() => setReloadKey((key) => key + 1)}
          emptyTitle="Chưa có mẫu nào"
          emptyDescription="Tạo mẫu đầu tiên để dùng lại khi thêm món."
          emptyAction={
            <button
              type="button"
              className="button button--primary"
              onClick={() => setEditing({ mode: 'new' })}
            >
              + Thêm mẫu
            </button>
          }
        >
          <div className="admin-list">
            {templates.map((template) => (
              <div className="admin-row" key={template.id}>
                <div className="admin-row__main">
                  <span className="admin-row__title">{template.name}</span>
                  <span className="admin-row__meta">
                    Nhóm “{template.group_name}” · chọn {template.min_select}–{template.max_select}{' '}
                    · {(choicesByTemplate.get(template.id) ?? []).length} lựa chọn
                  </span>
                </div>
                <div className="admin-row__actions">
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={() => startEdit(template, choicesByTemplate.get(template.id) ?? [])}
                  >
                    Sửa
                  </button>
                  <button
                    type="button"
                    className="button button--ghost"
                    onClick={() => void onDelete(template)}
                  >
                    Xoá
                  </button>
                </div>
              </div>
            ))}
          </div>
        </ScreenState>

      {editing ? (
        <TemplateForm
          templateId={editing.mode === 'edit' ? editing.id : undefined}
          initial={
            editing.mode === 'edit'
              ? editing.draft
              : {
                  name: '',
                  group_name: 'Chọn size',
                  min_select: 1,
                  max_select: 1,
                  choices: [{ name: '', price_delta: 0, is_default: true, is_available: true }],
                }
          }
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
