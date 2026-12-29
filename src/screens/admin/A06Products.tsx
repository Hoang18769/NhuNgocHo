import { useCallback, useEffect, useMemo, useState } from 'react'
import { friendlyDataError } from '@/lib/errors'
import { notifyError } from '@/lib/notify'
import { useDebounced } from '@/lib/useDebounced'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import {
  duplicateProduct,
  fetchAdminMenu,
  fetchCategories,
  fetchProducts,
  fetchSalesCounts,
  setProductAvailability,
} from '@/data/menuAdmin'
import type {
  AdminMenuData,
  Category,
  Product,
  ProductSortKey,
  TemplateOption,
  VariantChoice,
  VariantGroup,
} from '@/data/menuAdmin'
import { ProductForm } from '@/features/admin/ProductForm'
import { groupNameKey, variantGroupsForProduct } from '@/data/menu'
import { formatVnd } from '@/lib/money'

const SORT_LABELS: Record<ProductSortKey, string> = {
  default: 'Mặc định',
  category: 'Danh mục',
  'price-asc': 'Giá tăng',
  'price-desc': 'Giá giảm',
  'name-asc': 'Tên A-Z',
  'sales-desc': 'Bán chạy',
}

/** Field null từ DB vẫn phải hiện ra, không ẩn. */
function showValue(value: string | null | undefined): string {
  return value && value.trim() ? value : '— (trống)'
}

/** A-06 — Quản lý món (/admin/products). Truy vấn DB sau debounce. */
export function A06Products() {
  const [categories, setCategories] = useState<Category[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [groups, setGroups] = useState<VariantGroup[]>([])
  const [choices, setChoices] = useState<VariantChoice[]>([])
  const [sales, setSales] = useState<Map<number, number>>(new Map())
  const [templates, setTemplates] = useState<TemplateOption[]>([])
  const [toppingSuggestions, setToppingSuggestions] = useState<{ product_id: number; topping_id: number }[]>([])

  const [searchInput, setSearchInput] = useState('')
  const search = useDebounced(searchInput, 350)
  const [categoryId, setCategoryId] = useState<number | 'all'>('all')
  const [sortKey, setSortKey] = useState<ProductSortKey>('default')
  const [reloadKey, setReloadKey] = useState(0)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<{ key: string; message: string } | null>(null)
  const [refError, setRefError] = useState<string | null>(null)

  const rowsKey = `${search}|${categoryId}|${sortKey}|${reloadKey}`

  const [editing, setEditing] = useState<{ mode: 'new' } | { mode: 'edit'; product: Product } | null>(
    null,
  )
  const [actionError, setActionError] = useState<string | null>(null)

  // Danh mục, lựa chọn, topping, lượt bán: tải một lần.
  useEffect(() => {
    let cancelled = false
    Promise.all([fetchCategories(), fetchSalesCounts(), fetchAdminMenu()])
      .then(([categoryRows, salesMap, menu]) => {
        if (cancelled) return
        setCategories(categoryRows)
        setSales(salesMap)
        setGroups(menu.variantGroups)
        setChoices(menu.variantChoices)
        setToppingSuggestions(menu.toppingSuggestions)
        setTemplates(buildTemplates(menu))
      })
      .catch((err: unknown) => {
        if (!cancelled) setRefError(friendlyDataError(err))
      })
    return () => {
      cancelled = true
    }
    // Chỉ tải lại khi có thao tác ghi (refresh) làm dữ liệu tham chiếu đổi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey])

  // Món: TRUY VẤN DB mỗi khi bộ lọc (đã debounce) hoặc sắp xếp đổi.
  // Sắp theo lượt bán thì sắp trên kết quả đã có lượt bán tải từ DB.
  useEffect(() => {
    let cancelled = false
    fetchProducts({ search, categoryId, sort: sortKey === 'sales-desc' ? 'default' : sortKey })
      .then((result) => {
        if (cancelled) return
        const ordered =
          sortKey === 'sales-desc'
            ? [...result].sort(
                (a, b) => (sales.get(b.id) ?? 0) - (sales.get(a.id) ?? 0),
              )
            : result
        setProducts(ordered)
        setLoadedKey(rowsKey)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setLoadError({ key: rowsKey, message: friendlyDataError(err) })
      })
    return () => {
      cancelled = true
    }
  }, [search, categoryId, sortKey, rowsKey, sales])

  const currentError = loadError?.key === rowsKey ? loadError.message : null
  const state = currentError
    ? ('error' as const)
    : refError
      ? ('error' as const)
      : loadedKey !== rowsKey
        ? ('loading' as const)
        : products.length === 0
          ? ('empty' as const)
          : ('success' as const)

  const categoryById = useMemo(() => {
    const map = new Map<number, Category>()
    for (const category of categories) map.set(category.id, category)
    return map
  }, [categories])

  /**
   * Mặc định: gom theo đúng thứ tự danh mục (sort_order), trong mỗi danh mục
   * theo sort_order của món. Nhờ vậy lướt hết Kimbap mới sang món Gà.
   */
  const rows = useMemo(() => {
    if (sortKey !== 'default') return products
    const categoryOrder = (product: Product) =>
      categoryById.get(product.category_id)?.sort_order ?? Number.MAX_SAFE_INTEGER
    return [...products].sort(
      (a, b) =>
        categoryOrder(a) - categoryOrder(b) ||
        a.sort_order - b.sort_order ||
        a.id - b.id,
    )
  }, [products, sortKey, categoryById])

  const refresh = useCallback(() => setReloadKey((key) => key + 1), [])

  function groupsFor(productId: number): VariantGroup[] {
    return groups.filter((group) => group.product_id === productId)
  }

  function choicesFor(groupId: number): VariantChoice[] {
    return choices.filter((choice) => choice.group_id === groupId)
  }

  /** FR-37a/D-47: nhóm hiệu lực của món (nhóm riêng + nhóm chung chưa bị tùy chỉnh thay thế). */
  function groupsSummary(product: Product): string {
    const effective = variantGroupsForProduct(groups, product)
    if (effective.length === 0) return ''
    return effective
      .map((group) => {
        const count = choicesFor(group.id).length
        if (group.category_id != null) return `${group.name} (${count}, chung)`
        const overridesShared = groups.some(
          (shared) =>
            shared.category_id === product.category_id &&
            groupNameKey(shared.name) === groupNameKey(group.name),
        )
        return `${group.name} (${count}${overridesShared ? ', riêng' : ''})`
      })
      .join(', ')
  }

  /** Món cùng danh mục, đã loại chính nó — dùng cho cảnh báo trùng tên (FR-36). */
  function siblingsFor(categoryId: number | undefined, ownId: number | undefined) {
    if (categoryId === undefined) return []
    return products
      .filter((product) => product.category_id === categoryId && product.id !== ownId)
      .map((product) => ({ id: product.id, name: product.name }))
  }

  async function toggleSold(product: Product) {
    setActionError(null)
    try {
      await setProductAvailability(product.id, !product.is_available)
      refresh()
    } catch (err) {
      { const msg = friendlyDataError(err); setActionError(msg); notifyError(msg) }
    }
  }

  // Giữ lại để bật lại nút "Nhân bản" khi cần; hiện nút đang bị ẩn trong JSX.
  void onDuplicate
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async function onDuplicate(product: Product) {
    setActionError(null)
    try {
      await duplicateProduct(
        product,
        groupsFor(product.id),
        choices,
        toppingSuggestions
          .filter((suggestion) => suggestion.product_id === product.id)
          .map((suggestion) => suggestion.topping_id),
      )
      refresh()
    } catch (err) {
      { const msg = friendlyDataError(err); setActionError(msg); notifyError(msg) }
    }
  }

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader>
        <input
          className="admin-input admin-input--grow"
          placeholder={`Tìm trong ${rows.length} món…`}
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && searchInput) {
              event.preventDefault()
              setSearchInput('')
            }
          }}
          aria-label="Tìm món"
        />
        <select
          className="admin-select admin-products__category-select"
          value={categoryId}
          onChange={(event) =>
            setCategoryId(event.target.value === 'all' ? 'all' : Number(event.target.value))
          }
          aria-label="Lọc theo danh mục"
        >
          <option value="all">Tất cả danh mục</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
        <select
          className="admin-select"
          value={sortKey}
          onChange={(event) => setSortKey(event.target.value as ProductSortKey)}
          aria-label="Sắp xếp"
        >
          {(Object.keys(SORT_LABELS) as ProductSortKey[]).map((key) => (
            <option key={key} value={key}>
              {SORT_LABELS[key]}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="button button--primary admin-page-header__add"
          onClick={() => setEditing({ mode: 'new' })}
        >
          + Thêm<span className="admin-page-header__add-suffix"> món</span>
        </button>
      </AdminPageHeader>

      {actionError ? <p className="admin-error">{actionError}</p> : null}

      <ScreenState
        state={state}
        errorMessage={currentError ?? refError ?? 'Không tải được dữ liệu.'}
        onRetry={refresh}
        emptyTitle="Không có món nào khớp"
        emptyDescription="Thử xoá bộ lọc hoặc từ khoá tìm kiếm."
        emptyAction={
          <button
            type="button"
            className="button button--primary"
            onClick={() => setEditing({ mode: 'new' })}
          >
            + Thêm món
          </button>
        }
      >
        <div className="admin-table-wrap admin-products-table">
          <table className="admin-table">
            <thead>
              <tr>
                <th className="admin-cell--narrow">Ảnh</th>
                <th className="admin-cell--name">Tên món</th>
                <th className="admin-cell--narrow">Giá gốc</th>
                <th>Mô tả</th>
                <th>Tùy chọn</th>
                <th className="admin-cell--narrow">Đơn vị</th>
                <th>Danh mục</th>
                <th className="admin-cell--narrow">Đã bán</th>
                <th className="admin-cell--narrow">Bán</th>
                <th className="admin-cell--actions">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((product) => (
                <tr key={product.id}>
                  <td className="admin-cell--narrow">
                    {product.image_url ? (
                      <img
                        className="admin-thumb"
                        src={product.image_url}
                        alt={product.name}
                        loading="lazy"
                      />
                    ) : (
                      <span className="admin-thumb admin-thumb--empty" aria-label="Chưa có ảnh">
                        ?
                      </span>
                    )}
                  </td>
                  <td className="admin-cell--name">
                    {product.name}
                    {product.is_featured ? ' ★' : ''}
                    {product.is_active ? '' : ' (ẩn)'}
                  </td>
                  <td className="admin-cell--narrow">{formatVnd(product.base_price)}</td>
                  <td className="admin-cell--wrap">{showValue(product.description)}</td>
                  <td>
                    {groupsSummary(product) || '— (chưa có)'}
                  </td>
                  <td className="admin-cell--narrow">{showValue(product.unit)}</td>
                  <td>{categoryById.get(product.category_id)?.name ?? '— (không rõ)'}</td>
                  <td className="admin-cell--narrow">{sales.get(product.id) ?? 0}</td>
                  <td className="admin-cell--narrow">
                    <label className="admin-checkbox">
                      <input
                        type="checkbox"
                        checked={product.is_available}
                        onChange={() => void toggleSold(product)}
                      />
                      {product.is_available ? 'Còn' : 'Hết'}
                    </label>
                  </td>
                  <td className="admin-cell--actions">
                    <button
                      type="button"
                      className="button button--secondary"
                      onClick={() => setEditing({ mode: 'edit', product })}
                    >
                      Sửa
                    </button>
                    {/* Tạm ẩn: nhân bản từng gây ra bản sao trùng trong menu.
                    <button
                      type="button"
                      className="button button--ghost"
                      onClick={() => void onDuplicate(product)}
                    >
                      Nhân bản
                    </button>
                    */}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="admin-mobile-records admin-product-records">
          {rows.map((product) => (
            <article className="admin-mobile-record" key={product.id}>
              <div className="admin-mobile-record__header">
                {product.image_url ? (
                  <img className="admin-thumb" src={product.image_url} alt={product.name} loading="lazy" />
                ) : (
                  <span className="admin-thumb admin-thumb--empty" aria-label="Chưa có ảnh">?</span>
                )}
                <div className="admin-mobile-record__identity">
                  <h3 className="admin-mobile-record__title">
                    {product.name}{product.is_featured ? ' ★' : ''}{product.is_active ? '' : ' (ẩn)'}
                  </h3>
                  <strong>{formatVnd(product.base_price)} / {showValue(product.unit)}</strong>
                  <span>{categoryById.get(product.category_id)?.name ?? '— (không rõ)'}</span>
                </div>
              </div>
              <p className="admin-mobile-record__description">{showValue(product.description)}</p>
              <dl className="admin-mobile-record__details">
                <div>
                  <dt>Tùy chọn</dt>
                  <dd>
                    {groupsSummary(product) || 'Chưa có'}
                  </dd>
                </div>
                <div><dt>Đã bán</dt><dd>{sales.get(product.id) ?? 0}</dd></div>
              </dl>
              <div className="admin-mobile-record__actions">
                <label className="admin-checkbox">
                  <input
                    type="checkbox"
                    checked={product.is_available}
                    onChange={() => void toggleSold(product)}
                  />
                  {product.is_available ? 'Còn bán' : 'Hết món'}
                </label>
                <button
                  type="button"
                  className="button button--secondary"
                  onClick={() => setEditing({ mode: 'edit', product })}
                >
                  Sửa món
                </button>
              </div>
            </article>
          ))}
        </div>
      </ScreenState>

      {editing ? (
        <ProductForm
          categories={categories}
          toppings={products.filter(
            (product) =>
              product.is_active && categoryById.get(product.category_id)?.kind === 'topping',
          )}
          product={editing.mode === 'edit' ? editing.product : undefined}
          groups={editing.mode === 'edit' ? groupsFor(editing.product.id) : []}
          choices={choices}
          toppingIds={
            editing.mode === 'edit'
              ? toppingSuggestions
                  .filter((suggestion) => suggestion.product_id === editing.product.id)
                  .map((suggestion) => suggestion.topping_id)
              : []
          }
          templates={templates}
          categoryGroups={groups.filter((group) => group.category_id !== null)}
          siblings={siblingsFor(
            editing.mode === 'edit' ? editing.product.category_id : undefined,
            editing.mode === 'edit' ? editing.product.id : undefined,
          )}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            refresh()
          }}
        />
      ) : null}
    </section>
  )
}

/** Gom mẫu và lựa chọn của mẫu thành dạng áp được vào form món (FR-38). */
function buildTemplates(menu: AdminMenuData): TemplateOption[] {
  return menu.templates.map((template) => ({
    id: template.id,
    name: template.name,
    group_name: template.group_name,
    min_select: template.min_select,
    max_select: template.max_select,
    choices: menu.templateChoices
      .filter((choice) => choice.template_id === template.id)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((choice) => ({
        name: choice.name,
        price_delta: choice.price_delta,
        is_default: choice.is_default,
        is_available: true,
      })),
  }))
}

