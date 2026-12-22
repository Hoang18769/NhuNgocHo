import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { friendlyDataError } from '@/lib/errors'
import { notifyError } from '@/lib/notify'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { groupNameKey } from '@/data/menu'
import { deleteCategoryGroup, fetchAdminMenu } from '@/data/menuAdmin'
import type { AdminMenuData, VariantChoice, VariantGroup } from '@/data/menuAdmin'
import { CategoryGroupForm } from '@/features/admin/CategoryGroupForm'
import { formatVnd } from '@/lib/money'

type Editing = { mode: 'new' } | { mode: 'edit'; group: VariantGroup }

/**
 * A-15 — Nhóm lựa chọn chung của danh mục (/admin/variants?category=id).
 * FR-37a: sửa một chỗ áp cho mọi món trong danh mục, kể cả món thêm sau.
 * Món nào có nhóm riêng trùng tên thì nhóm riêng thay thế cho riêng món đó (D-47).
 */
export function A15Variants() {
  const [searchParams, setSearchParams] = useSearchParams()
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
        setError(null)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(friendlyDataError(err))
      })
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  const categories = data?.categories ?? []
  const requestedCategory = Number(searchParams.get('category'))
  const selectedCategory =
    categories.find((category) => category.id === requestedCategory) ?? categories[0]

  const sharedGroups = useMemo(
    () =>
      (data?.variantGroups ?? [])
        .filter((group) => group.category_id === selectedCategory?.id)
        .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id),
    [data, selectedCategory],
  )

  const choicesByGroup = useMemo(() => {
    const map = new Map<number, VariantChoice[]>()
    for (const choice of data?.variantChoices ?? []) {
      const list = map.get(choice.group_id) ?? []
      list.push(choice)
      map.set(choice.group_id, list)
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
    }
    return map
  }, [data])

  const categoryProducts = useMemo(
    () => (data?.products ?? []).filter((product) => product.category_id === selectedCategory?.id),
    [data, selectedCategory],
  )

  function overrideCount(group: VariantGroup): number {
    const key = groupNameKey(group.name)
    const productIds = new Set(
      (data?.variantGroups ?? [])
        .filter(
          (item) =>
            item.product_id != null &&
            item.category_id == null &&
            groupNameKey(item.name) === key,
        )
        .map((item) => item.product_id),
    )
    return categoryProducts.filter((product) => productIds.has(product.id)).length
  }

  function selectCategory(value: string) {
    setEditing(null)
    setActionError(null)
    setSearchParams({ category: value }, { replace: true })
  }

  async function onDelete(group: VariantGroup) {
    if (
      !window.confirm(
        `Xoá nhóm chung “${group.name}” của danh mục “${selectedCategory?.name ?? ''}”? Món nào đang tùy chỉnh riêng cùng tên vẫn giữ nhóm riêng đó.`,
      )
    ) {
      return
    }
    setActionError(null)
    try {
      await deleteCategoryGroup(group.id)
      setReloadKey((key) => key + 1)
    } catch (err) {
      const message = friendlyDataError(err)
      setActionError(message)
      notifyError(message)
    }
  }

  const state = data === null
    ? error
      ? ('error' as const)
      : ('loading' as const)
    : !selectedCategory || sharedGroups.length === 0
      ? ('empty' as const)
      : ('success' as const)

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader
        actions={
          <button
            type="button"
            className="button button--primary"
            onClick={() => setEditing({ mode: 'new' })}
            disabled={!selectedCategory}
          >
            + Thêm nhóm chung
          </button>
        }
      >
        {categories.length > 0 ? (
          <select
            className="admin-select"
            value={selectedCategory?.id ?? ''}
            onChange={(event) => selectCategory(event.target.value)}
            aria-label="Chọn danh mục"
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
                {category.kind === 'topping' ? ' (topping)' : ''}
              </option>
            ))}
          </select>
        ) : null}
        <span className="admin-field__hint">
          Sửa một chỗ áp cho mọi món trong danh mục; món tùy chỉnh riêng cùng tên được ưu tiên.
        </span>
      </AdminPageHeader>

      {actionError ? <p className="admin-error">{actionError}</p> : null}

      <ScreenState
        state={state}
        errorMessage={error ?? 'Không tải được dữ liệu.'}
        onRetry={() => setReloadKey((key) => key + 1)}
        emptyTitle={
          selectedCategory
            ? `Danh mục “${selectedCategory.name}” chưa có nhóm lựa chọn chung`
            : 'Chưa có danh mục'
        }
        emptyDescription={
          selectedCategory
            ? 'Tạo nhóm chung để mọi món trong danh mục (kể cả món thêm sau) dùng chung bộ lựa chọn.'
            : 'Tạo danh mục trước khi thêm nhóm lựa chọn chung.'
        }
        emptyAction={
          selectedCategory ? (
            <button
              type="button"
              className="button button--primary"
              onClick={() => setEditing({ mode: 'new' })}
            >
              + Thêm nhóm chung
            </button>
          ) : undefined
        }
      >
        <div className="admin-list">
          {sharedGroups.map((group) => {
            const choices = choicesByGroup.get(group.id) ?? []
            const overrides = overrideCount(group)
            const applied = Math.max(categoryProducts.length - overrides, 0)
            return (
              <div className="admin-row" key={group.id}>
                <div className="admin-row__main">
                  <span className="admin-row__title">{group.name}</span>
                  <span className="admin-row__meta">
                    Chọn {group.min_select}–{group.max_select} · {choices.length} lựa chọn:{' '}
                    {choices
                      .map(
                        (choice) =>
                          `${choice.name} ${
                            choice.price_delta > 0 ? `+${formatVnd(choice.price_delta)}` : '0đ'
                          }`,
                      )
                      .join(', ')}
                  </span>
                  <span className="admin-row__meta">
                    Áp cho {applied}/{categoryProducts.length} món
                    {overrides > 0
                      ? ` · ${overrides} món đang tùy chỉnh riêng (dùng nhóm riêng thay nhóm này)`
                      : ''}
                  </span>
                </div>
                <div className="admin-row__actions">
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={() => setEditing({ mode: 'edit', group })}
                  >
                    Sửa
                  </button>
                  <button
                    type="button"
                    className="button button--ghost"
                    onClick={() => void onDelete(group)}
                  >
                    Xoá
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </ScreenState>

      {editing && selectedCategory ? (
        <CategoryGroupForm
          key={editing.mode === 'edit' ? editing.group.id : 'new'}
          categoryId={selectedCategory.id}
          categoryName={selectedCategory.name}
          group={editing.mode === 'edit' ? editing.group : undefined}
          groupChoices={
            editing.mode === 'edit' ? (choicesByGroup.get(editing.group.id) ?? []) : []
          }
          sharedGroups={sharedGroups}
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
