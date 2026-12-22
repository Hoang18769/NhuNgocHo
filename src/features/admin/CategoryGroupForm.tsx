import { useRef, useState } from 'react'
import { groupNameKey } from '@/data/menu'
import { saveCategoryGroup } from '@/data/menuAdmin'
import type {
  CategoryGroupDraft,
  ChoiceDraft,
  VariantChoice,
  VariantGroup,
} from '@/data/menuAdmin'
import { ChoiceEditor } from '@/features/admin/ChoiceEditor'
import { useDialogKeyboard } from '@/features/admin/useDialogKeyboard'

/**
 * FR-37a: thêm/sửa nhóm lựa chọn chung của một danh mục.
 * Nhóm này áp cho mọi món trong danh mục (kể cả món thêm sau); món có nhóm
 * riêng trùng tên sẽ dùng nhóm riêng thay thế (D-47).
 */
export function CategoryGroupForm({
  categoryId,
  categoryName,
  group,
  groupChoices = [],
  sharedGroups,
  onClose,
  onSaved,
}: {
  categoryId: number
  categoryName: string
  group?: VariantGroup
  groupChoices?: VariantChoice[]
  /** Các nhóm chung khác của cùng danh mục, để chặn trùng tên. */
  sharedGroups: VariantGroup[]
  onClose: () => void
  onSaved: () => void
}) {
  const [draft, setDraft] = useState<CategoryGroupDraft>(() => ({
    id: group?.id,
    category_id: categoryId,
    name: group?.name ?? '',
    min_select: group?.min_select ?? 1,
    max_select: group?.max_select ?? 1,
    choices:
      group !== undefined
        ? [...groupChoices]
            .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
            .map<ChoiceDraft>((choice) => ({
              id: choice.id,
              name: choice.name,
              price_delta: choice.price_delta,
              is_default: choice.is_default,
              is_available: choice.is_available,
            }))
        : [{ name: '', price_delta: 0, is_default: true, is_available: true }],
  }))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const dialogRef = useRef<HTMLFormElement>(null)
  useDialogKeyboard({ open: true, onClose, containerRef: dialogRef })

  function validate(): string | null {
    if (!draft.name.trim()) return 'Nhập tên nhóm.'
    const key = groupNameKey(draft.name)
    const duplicate = sharedGroups.find(
      (item) => item.id !== draft.id && groupNameKey(item.name) === key,
    )
    if (duplicate) {
      return `Danh mục đã có nhóm chung “${duplicate.name}”. Đổi tên nhóm khác.`
    }
    if (!Number.isInteger(draft.min_select) || draft.min_select < 1) {
      return 'Số chọn tối thiểu phải từ 1 trở lên.'
    }
    if (!Number.isInteger(draft.max_select) || draft.max_select < 1) {
      return 'Số chọn tối đa phải từ 1 trở lên.'
    }
    if (draft.min_select > draft.max_select) {
      return 'Số chọn tối thiểu không lớn hơn tối đa.'
    }
    if (draft.choices.length === 0) return 'Cần ít nhất 1 lựa chọn.'
    if (draft.max_select > draft.choices.length) {
      return 'Số chọn tối đa vượt số lựa chọn.'
    }
    if (draft.choices.some((choice) => !choice.name.trim())) {
      return 'Có lựa chọn chưa nhập tên.'
    }
    if (draft.choices.filter((choice) => choice.is_default).length > 1) {
      return 'Mỗi nhóm chỉ một lựa chọn mặc định.'
    }
    if (
      draft.choices.some(
        (choice) => !Number.isInteger(choice.price_delta) || choice.price_delta < 0,
      )
    ) {
      return 'Giá phụ thu phải là số nguyên không âm.'
    }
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
      await saveCategoryGroup({ ...draft, name: draft.name.trim() })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được nhóm lựa chọn.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="admin-dialog-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Nhóm lựa chọn chung"
    >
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
          {draft.id === undefined ? 'Thêm nhóm chung' : 'Sửa nhóm chung'}
        </h2>
        <p className="admin-field__hint">
          Nhóm này áp cho mọi món trong danh mục “{categoryName}” (kể cả món thêm sau). Món nào
          được tùy chỉnh riêng cùng tên sẽ dùng nhóm riêng thay cho nhóm chung.
        </p>

        <div className="admin-form-grid">
          <div className="admin-field admin-form-grid__full">
            <label className="admin-field__label" htmlFor="cg-name">
              Tên nhóm
            </label>
            <input
              id="cg-name"
              className="admin-input"
              value={draft.name}
              onChange={(event) => setDraft((prev) => ({ ...prev, name: event.target.value }))}
              placeholder="Ví dụ: Chế biến"
              autoFocus
            />
          </div>
          <div className="admin-field">
            <label className="admin-field__label" htmlFor="cg-min">
              Chọn tối thiểu
            </label>
            <input
              id="cg-min"
              className="admin-input"
              type="number"
              min={1}
              value={draft.min_select}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, min_select: Number(event.target.value) }))
              }
            />
          </div>
          <div className="admin-field">
            <label className="admin-field__label" htmlFor="cg-max">
              Chọn tối đa
            </label>
            <input
              id="cg-max"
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
        <ChoiceEditor
          choices={draft.choices}
          onChange={(choices) => setDraft((prev) => ({ ...prev, choices }))}
        />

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
