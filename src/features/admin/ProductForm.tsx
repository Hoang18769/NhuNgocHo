import { useRef, useState } from 'react'
import { draftFromTemplate, saveProduct } from '@/data/menuAdmin'
import { groupNameKey } from '@/data/menu'
import { uploadProductImage } from '@/data/storage'
import type {
  Category,
  ChoiceDraft,
  GroupDraft,
  Product,
  ProductDraft,
  TemplateOption,
  VariantChoice,
  VariantGroup,
} from '@/data/menuAdmin'
import { ChoiceEditor } from '@/features/admin/ChoiceEditor'
import { ImageInput } from '@/features/admin/ImageInput'
import { useDialogKeyboard } from '@/features/admin/useDialogKeyboard'
import { choiceFinalPrice } from '@/lib/pricing'
import { formatVnd, parseVndInput } from '@/lib/money'

type Props = {
  categories: Category[]
  toppings: Product[]
  product?: Product
  groups: VariantGroup[]
  choices: VariantChoice[]
  toppingIds: number[]
  /** Mẫu lựa chọn dùng lại được (A-07). */
  templates?: TemplateOption[]
  /** Nhóm lựa chọn chung của mọi danh mục (FR-37a); form tự lọc theo danh mục đang chọn. */
  categoryGroups?: VariantGroup[]
  /** Món cùng danh mục (đã loại chính nó), để cảnh báo trùng tên (FR-36). */
  siblings?: { id: number; name: string }[]
  onClose: () => void
  onSaved: () => void
}

/** Form thêm/sửa món (toàn màn hình, A-06). */
export function ProductForm({
  categories,
  toppings,
  product,
  groups,
  choices,
  toppingIds,
  templates = [],
  categoryGroups = [],
  siblings = [],
  onClose,
  onSaved,
}: Props) {
  const [draft, setDraft] = useState<ProductDraft>(() => ({
    id: product?.id,
    category_id: product?.category_id ?? categories[0]?.id ?? 0,
    name: product?.name ?? '',
    description: product?.description ?? null,
    image_url: product?.image_url ?? null,
    unit: product?.unit ?? 'phần',
    base_price: product?.base_price ?? 0,
    is_available: product?.is_available ?? true,
    is_active: product?.is_active ?? true,
    is_featured: product?.is_featured ?? false,
    sort_order: product?.sort_order ?? 0,
    groups: groups.map((group) => ({
      id: group.id,
      name: group.name,
      min_select: group.min_select,
      max_select: group.max_select,
      choices: choices
        .filter((choice) => choice.group_id === group.id)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map<ChoiceDraft>((choice) => ({
          id: choice.id,
          name: choice.name,
          price_delta: choice.price_delta,
          is_default: choice.is_default,
          is_available: choice.is_available,
        })),
    })),
    topping_ids: toppingIds,
  }))
  const [priceInput, setPriceInput] = useState(String(product?.base_price ?? 0))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const dialogRef = useRef<HTMLFormElement>(null)
  useDialogKeyboard({ open: true, onClose, containerRef: dialogRef })

  function patch(next: Partial<ProductDraft>) {
    setDraft((prev) => ({ ...prev, ...next }))
  }

  function patchGroup(index: number, next: Partial<GroupDraft>) {
    setDraft((prev) => ({
      ...prev,
      groups: prev.groups.map((group, i) => (i === index ? { ...group, ...next } : group)),
    }))
  }

  function addGroup() {
    setDraft((prev) => ({
      ...prev,
      groups: [
        ...prev.groups,
        {
          name: 'Chọn size',
          min_select: 1,
          max_select: 1,
          choices: [{ name: '', price_delta: 0, is_default: true, is_available: true }],
        },
      ],
    }))
  }

  function removeGroup(index: number) {
    setDraft((prev) => ({ ...prev, groups: prev.groups.filter((_, i) => i !== index) }))
  }

  function toggleTopping(id: number) {
    setDraft((prev) => ({
      ...prev,
      topping_ids: prev.topping_ids.includes(id)
        ? prev.topping_ids.filter((toppingId) => toppingId !== id)
        : [...prev.topping_ids, id],
    }))
  }

  /** FR-37a/D-47: nhóm chung của danh mục đang chọn. Món có nhóm riêng trùng tên
   *  thì nhóm riêng thay thế nhóm chung cho riêng món đó (tùy chỉnh riêng). */
  const sharedGroups = categoryGroups
    .filter((group) => group.category_id === draft.category_id)
    .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
  const ownNames = new Set(draft.groups.map((group) => groupNameKey(group.name)))
  const visibleSharedGroups = sharedGroups.filter(
    (group) => !ownNames.has(groupNameKey(group.name)),
  )
  const categoryName =
    categories.find((category) => category.id === draft.category_id)?.name ?? 'danh mục'

  function sharedChoicesFor(groupId: number): VariantChoice[] {
    return choices
      .filter((choice) => choice.group_id === groupId)
      .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
  }

  /** Sao chép nhóm chung thành nhóm riêng của món (bỏ id để tạo lựa chọn riêng). */
  function customizeGroup(group: VariantGroup) {
    const next: GroupDraft = {
      name: group.name,
      min_select: group.min_select,
      max_select: group.max_select,
      choices: sharedChoicesFor(group.id).map<ChoiceDraft>((choice) => ({
        name: choice.name,
        price_delta: choice.price_delta,
        is_default: choice.is_default,
        is_available: choice.is_available,
      })),
    }
    if (draft.groups.some((item) => groupNameKey(item.name) === groupNameKey(next.name))) {
      return
    }
    setError(null)
    setDraft((prev) => ({ ...prev, groups: [...prev.groups, next] }))
  }

  /** Bỏ tùy chỉnh riêng: món dùng lại nhóm chung của danh mục. */
  function revertOverride(name: string) {
    setError(null)
    setDraft((prev) => ({
      ...prev,
      groups: prev.groups.filter((group) => groupNameKey(group.name) !== groupNameKey(name)),
    }))
  }

  /** FR-38: áp mẫu là sao chép dữ liệu vào nhóm của món, không liên kết lâu dài. */
  function applyTemplate(templateId: string) {
    const template = templates.find((item) => String(item.id) === templateId)
    if (!template) return
    const next = draftFromTemplate(template)
    const duplicated = draft.groups.some(
      (group) => groupNameKey(group.name) === groupNameKey(next.name),
    )
    if (duplicated) {
      setError(`Món đã có nhóm “${next.name}”. Đổi tên nhóm đó hoặc xoá trước khi áp mẫu.`)
      return
    }
    setError(null)
    setDraft((prev) => ({ ...prev, groups: [...prev.groups, next] }))
  }

  /** FR-36: cảnh báo trùng tên trong cùng danh mục (không chặn lưu). */
  const duplicateName = (() => {
    const typed = draft.name.trim().toLowerCase()
    if (!typed) return false
    return siblings.some((item) => item.name.trim().toLowerCase() === typed)
  })()

  function validate(): string | null {
    if (!draft.name.trim()) return 'Nhập tên món.'
    if (!draft.category_id) return 'Chọn danh mục.'
    if (!draft.unit.trim()) return 'Nhập đơn vị.'
    if (!Number.isInteger(draft.base_price) || draft.base_price < 0) {
      return 'Giá gốc phải là số nguyên không âm.'
    }
    const ownGroupNames = new Set<string>()
    for (const group of draft.groups) {
      if (!group.name.trim()) return 'Có nhóm lựa chọn chưa nhập tên.'
      const key = groupNameKey(group.name)
      if (ownGroupNames.has(key)) {
        return `Có hai nhóm lựa chọn cùng tên “${group.name.trim()}”.`
      }
      ownGroupNames.add(key)
      if (group.choices.length === 0) return `Nhóm “${group.name}” cần ít nhất 1 lựa chọn.`
      if (group.max_select > group.choices.length) {
        return `Nhóm “${group.name}”: số chọn tối đa vượt số lựa chọn.`
      }
      if (group.min_select < 1) {
        return `Nhóm “${group.name}”: số chọn tối thiểu phải từ 1 trở lên.`
      }
      if (group.min_select > group.max_select) {
        return `Nhóm “${group.name}”: tối thiểu lớn hơn tối đa.`
      }
      if (group.choices.filter((choice) => choice.is_default).length > 1) {
        return `Nhóm “${group.name}”: chỉ một lựa chọn mặc định.`
      }
      if (group.choices.some((choice) => !choice.name.trim())) {
        return `Nhóm “${group.name}”: có lựa chọn chưa nhập tên.`
      }
      if (group.choices.some((choice) => choice.price_delta < 0)) {
        return `Nhóm “${group.name}”: giá phụ thu không được âm.`
      }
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
      await saveProduct(draft)
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được món.')
    } finally {
      setSaving(false)
    }
  }

  const toppingOnly = categories.filter((category) => category.kind === 'topping')
  const finalPriceGroups = [
    ...draft.groups.map((group, index) => ({
      key: group.id !== undefined ? `own-${group.id}` : `own-new-${index}`,
      name: group.name,
      shared: false,
      choices: group.choices,
    })),
    ...visibleSharedGroups.map((group) => ({
      key: `shared-${group.id}`,
      name: group.name,
      shared: true,
      choices: sharedChoicesFor(group.id),
    })),
  ]

  return (
    <div className="admin-dialog-overlay" role="dialog" aria-modal="true" aria-label="Món">
      <form
        ref={dialogRef}
        className="admin-dialog"
        onSubmit={(event) => {
          event.preventDefault()
          void onSave()
        }}
        noValidate
      >
        <h2 className="admin-dialog__title">{product ? 'Sửa món' : 'Thêm món'}</h2>

        <div className="admin-form-grid">
          <div className="admin-field admin-form-grid__full">
            <label className="admin-field__label" htmlFor="p-name">
              Tên món
            </label>
            <input
              id="p-name"
              className="admin-input"
              value={draft.name}
              onChange={(event) => patch({ name: event.target.value })}
              autoFocus
            />
            {duplicateName ? (
              <span className="admin-field__hint">
                Đã có món cùng tên trong danh mục này. Vẫn lưu được, nhưng dễ nhầm khi chọn món.
              </span>
            ) : null}
          </div>

          <div className="admin-field">
            <label className="admin-field__label" htmlFor="p-category">
              Danh mục
            </label>
            <select
              id="p-category"
              className="admin-select"
              value={draft.category_id}
              onChange={(event) => patch({ category_id: Number(event.target.value) })}
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                  {category.kind === 'topping' ? ' (topping)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label className="admin-field__label" htmlFor="p-unit">
              Đơn vị
            </label>
            <input
              id="p-unit"
              className="admin-input"
              value={draft.unit}
              onChange={(event) => patch({ unit: event.target.value })}
            />
          </div>

          <div className="admin-field">
            <label className="admin-field__label" htmlFor="p-price">
              Giá gốc (đ)
            </label>
            <input
              id="p-price"
              className="admin-input"
              inputMode="numeric"
              value={priceInput}
              onChange={(event) => {
                setPriceInput(event.target.value)
                const parsed = parseVndInput(event.target.value)
                patch({ base_price: parsed ?? 0 })
              }}
            />
            <span className="admin-field__hint">Giá của lựa chọn mặc định hoặc rẻ nhất.</span>
          </div>

          <div className="admin-field">
            <label className="admin-field__label" htmlFor="p-sort">
              Thứ tự
            </label>
            <input
              id="p-sort"
              className="admin-input"
              type="number"
              value={draft.sort_order}
              onChange={(event) => patch({ sort_order: Number(event.target.value) })}
            />
          </div>

          <div className="admin-field admin-form-grid__full">
            <label className="admin-field__label" htmlFor="p-desc">
              Mô tả
            </label>
            <textarea
              id="p-desc"
              className="admin-input admin-textarea--short"
              value={draft.description ?? ''}
              onChange={(event) => patch({ description: event.target.value })}
            />
          </div>

          <div className="admin-field admin-form-grid__full">
            <span className="admin-field__label">Ảnh món</span>
            <ImageInput
              value={draft.image_url}
              onChange={(url) => patch({ image_url: url })}
              upload={uploadProductImage}
              label="Ảnh món"
            />
          </div>

          <div className="admin-field admin-form-grid__full">
            <span className="admin-field__label">Trạng thái</span>
            <label className="admin-checkbox">
              <input
                type="checkbox"
                checked={draft.is_active}
                onChange={(event) => patch({ is_active: event.target.checked })}
              />
              Đang bán (hiện trên menu)
            </label>
            <label className="admin-checkbox">
              <input
                type="checkbox"
                checked={draft.is_available}
                onChange={(event) => patch({ is_available: event.target.checked })}
              />
              Còn hàng (bỏ chọn = Hết món)
            </label>
            <label className="admin-checkbox">
              <input
                type="checkbox"
                checked={draft.is_featured}
                onChange={(event) => patch({ is_featured: event.target.checked })}
              />
              Best Seller
            </label>
          </div>
        </div>

        <div className="admin-toolbar">
          <p className="admin-subheading">Nhóm lựa chọn</p>
          <span className="admin-toolbar__spacer" />
          {templates.length > 0 ? (
            <select
              className="admin-select"
              value=""
              onChange={(event) => {
                applyTemplate(event.target.value)
                event.target.value = ''
              }}
              aria-label="Áp mẫu lựa chọn"
            >
              <option value="">Áp mẫu…</option>
              {templates.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name} — nhóm “{template.group_name}”
                </option>
              ))}
            </select>
          ) : null}
          <button type="button" className="button button--secondary" onClick={addGroup}>
            + Thêm nhóm
          </button>
        </div>

        {sharedGroups.length > 0 ? (
          <div className="admin-panel">
            <div className="admin-toolbar">
              <p className="admin-subheading" style={{ margin: 0 }}>
                Nhóm lựa chọn chung của danh mục “{categoryName}”
              </p>
              <span className="admin-toolbar__spacer" />
              <a
                className="button button--ghost"
                href={`/admin/variants?category=${draft.category_id}`}
              >
                Sửa nhóm chung
              </a>
            </div>
            <p className="admin-field__hint">
              Nhóm chung áp cho mọi món trong danh mục (kể cả món thêm sau). Bấm “Tùy chỉnh
              cho món này” để món này dùng bộ lựa chọn riêng thay cho nhóm chung.
            </p>
            {visibleSharedGroups.length === 0 ? (
              <p className="admin-field__hint">
                Món này đang tùy chỉnh riêng tất cả nhóm chung của danh mục.
              </p>
            ) : (
              visibleSharedGroups.map((group) => (
                <div className="admin-row" key={group.id}>
                  <div className="admin-row__main">
                    <span className="admin-row__title">
                      {group.name} <span className="admin-field__hint">(chung)</span>
                    </span>
                    <span className="admin-row__meta">
                      Chọn {group.min_select}–{group.max_select} ·{' '}
                      {sharedChoicesFor(group.id)
                        .map(
                          (choice) =>
                            `${choice.name} ${
                              choice.price_delta > 0
                                ? `+${formatVnd(choice.price_delta)}`
                                : '0đ'
                            }`,
                        )
                        .join(', ')}
                    </span>
                  </div>
                  <div className="admin-row__actions">
                    <button
                      type="button"
                      className="button button--secondary"
                      onClick={() => customizeGroup(group)}
                    >
                      Tùy chỉnh cho món này
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : null}

        {draft.groups.length === 0 && visibleSharedGroups.length === 0 ? (
          <p className="admin-field__hint">
            Món không có nhóm lựa chọn thì khách đặt trực tiếp theo giá gốc.
          </p>
        ) : null}

        {draft.groups.map((group, index) => {
          const overriddenShared = sharedGroups.find(
            (shared) => groupNameKey(shared.name) === groupNameKey(group.name),
          )
          return (
            <div className="admin-panel" key={group.id ?? `new-group-${index}`}>
              <div className="admin-toolbar">
                <input
                  className="admin-input"
                  value={group.name}
                  onChange={(event) => patchGroup(index, { name: event.target.value })}
                  placeholder="Tên nhóm"
                  aria-label={`Tên nhóm ${index + 1}`}
                />
                {overriddenShared ? (
                  <button
                    type="button"
                    className="button button--ghost"
                    onClick={() => revertOverride(group.name)}
                  >
                    Dùng lại nhóm chung
                  </button>
                ) : null}
                <button
                  type="button"
                  className="button button--ghost"
                  onClick={() => removeGroup(index)}
                >
                  Xoá nhóm
                </button>
              </div>
              {overriddenShared ? (
                <p className="admin-field__hint">
                  Tùy chỉnh riêng: nhóm này thay nhóm chung “{overriddenShared.name}” cho riêng
                  món này; các món khác trong danh mục vẫn dùng nhóm chung.
                </p>
              ) : null}
              <div className="admin-toolbar">
                <label className="admin-field__label" htmlFor={`g-min-${index}`}>
                  Tối thiểu
                </label>
                <input
                  id={`g-min-${index}`}
                  className="admin-input"
                  type="number"
                  min={1}
                  value={group.min_select}
                  onChange={(event) => patchGroup(index, { min_select: Number(event.target.value) })}
                  style={{ maxWidth: '90px' }}
                />
                <label className="admin-field__label" htmlFor={`g-max-${index}`}>
                  Tối đa
                </label>
                <input
                  id={`g-max-${index}`}
                  className="admin-input"
                  type="number"
                  min={1}
                  value={group.max_select}
                  onChange={(event) => patchGroup(index, { max_select: Number(event.target.value) })}
                  style={{ maxWidth: '90px' }}
                />
              </div>
              <ChoiceEditor
                choices={group.choices}
                onChange={(next) => patchGroup(index, { choices: next })}
                basePrice={draft.base_price}
              />
            </div>
          )
        })}

        {finalPriceGroups.length > 0 ? (
          <>
            <p className="admin-subheading">Bảng giá cuối để đối chiếu menu giấy</p>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Nhóm</th>
                    <th>Lựa chọn</th>
                    <th className="admin-cell--narrow">Phụ thu</th>
                    <th className="admin-cell--narrow">Giá cuối</th>
                  </tr>
                </thead>
                <tbody>
                  {finalPriceGroups.flatMap((group) =>
                    group.choices.map((choice, choiceIndex) => (
                      <tr key={`${group.key}-${choice.id ?? choiceIndex}`}>
                        <td>
                          {choiceIndex === 0
                            ? `${group.name || '— (chưa đặt tên)'}${group.shared ? ' (chung)' : ''}`
                            : ''}
                        </td>
                        <td>{choice.name || '— (chưa đặt tên)'}</td>
                        <td className="admin-cell--narrow">
                          {choice.price_delta > 0 ? `+${formatVnd(choice.price_delta)}` : '0đ'}
                        </td>
                        <td className="admin-cell--narrow">
                          {formatVnd(choiceFinalPrice(draft.base_price, choice.price_delta))}
                        </td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : null}

        {toppingOnly.length > 0 ? (
          <>
            <p className="admin-subheading">Topping gợi ý</p>
            <div className="admin-toolbar">
              {toppings.map((topping) => (
                <label className="admin-checkbox" key={topping.id}>
                  <input
                    type="checkbox"
                    checked={draft.topping_ids.includes(topping.id)}
                    onChange={() => toggleTopping(topping.id)}
                  />
                  {topping.name}
                </label>
              ))}
            </div>
          </>
        ) : null}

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
            {saving ? 'Đang lưu…' : 'Lưu món'}
          </button>
        </div>
      </form>
    </div>
  )
}
