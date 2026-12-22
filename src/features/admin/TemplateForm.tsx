import { useRef, useState } from 'react'
import { saveTemplate } from '@/data/menuAdmin'
import type { ChoiceDraft, TemplateDraft } from '@/data/menuAdmin'
import { ChoiceEditor } from '@/features/admin/ChoiceEditor'
import { useDialogKeyboard } from '@/features/admin/useDialogKeyboard'

/** Form thêm/sửa mẫu lựa chọn (A-07). */
export function TemplateForm({
  templateId,
  initial,
  onClose,
  onSaved,
}: {
  templateId?: number
  initial: TemplateDraft
  onClose: () => void
  onSaved: () => void
}) {
  const [draft, setDraft] = useState<TemplateDraft>(initial)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const dialogRef = useRef<HTMLFormElement>(null)
  useDialogKeyboard({ open: true, onClose, containerRef: dialogRef })

  function setChoices(choices: ChoiceDraft[]) {
    setDraft((prev) => ({ ...prev, choices }))
  }

  function validate(): string | null {
    if (!draft.name.trim()) return 'Nhập tên mẫu.'
    if (!draft.group_name.trim()) return 'Nhập tên nhóm.'
    if (draft.max_select < 1) return 'Số chọn tối đa phải từ 1 trở lên.'
    if (draft.min_select > draft.max_select) return 'Số chọn tối thiểu không lớn hơn tối đa.'
    if (draft.choices.length === 0) return 'Cần ít nhất 1 lựa chọn.'
    if (draft.choices.some((choice) => !choice.name.trim())) return 'Có lựa chọn chưa nhập tên.'
    const defaults = draft.choices.filter((choice) => choice.is_default).length
    if (defaults > 1) return 'Mỗi nhóm chỉ một lựa chọn mặc định.'
    return null
  }

  async function onSave() {
    const message = validate()
    if (message) {
      setError(message)
      return
    }
    setError(null)
    setSaving(true)
    try {
      await saveTemplate({ ...draft, id: templateId })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được mẫu.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="admin-dialog-overlay" role="dialog" aria-modal="true" aria-label="Mẫu lựa chọn">
      <form
        ref={dialogRef}
        className="admin-dialog"
        onSubmit={(event) => {
          event.preventDefault()
          void onSave()
        }}
        noValidate
      >
        <h2 className="admin-dialog__title">
          {templateId === undefined ? 'Thêm mẫu' : 'Sửa mẫu'}
        </h2>

        <div className="admin-form-grid">
          <div className="admin-field">
            <label className="admin-field__label" htmlFor="tpl-name">
              Tên mẫu
            </label>
            <input
              id="tpl-name"
              className="admin-input"
              value={draft.name}
              onChange={(event) => setDraft((prev) => ({ ...prev, name: event.target.value }))}
              placeholder="Ví dụ: Size đồ uống"
            />
          </div>
          <div className="admin-field">
            <label className="admin-field__label" htmlFor="tpl-group">
              Tên nhóm
            </label>
            <input
              id="tpl-group"
              className="admin-input"
              value={draft.group_name}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, group_name: event.target.value }))
              }
              placeholder="Ví dụ: Chọn size"
            />
          </div>
          <div className="admin-field">
            <label className="admin-field__label" htmlFor="tpl-min">
              Chọn tối thiểu
            </label>
            <input
              id="tpl-min"
              className="admin-input"
              type="number"
              min={0}
              value={draft.min_select}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, min_select: Number(event.target.value) }))
              }
            />
          </div>
          <div className="admin-field">
            <label className="admin-field__label" htmlFor="tpl-max">
              Chọn tối đa
            </label>
            <input
              id="tpl-max"
              className="admin-input"
              type="number"
              min={1}
              value={draft.max_select}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, max_select: Number(event.target.value) }))
              }
            />
          </div>
        </div>

        <p className="admin-subheading">Lựa chọn</p>
        <ChoiceEditor choices={draft.choices} onChange={setChoices} />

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
