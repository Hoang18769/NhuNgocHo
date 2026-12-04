import { useCallback, useEffect, useMemo, useState } from 'react'
import { NavLink, useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { fetchMenuData } from '@/data/menu'
import type { Product, VariantChoice, VariantGroup, ToppingSuggestion } from '@/data/menu'
import { ScreenState } from '@/components/ScreenState'
import { Button } from '@/components/ui/button'
import { useCart } from '@/features/cart'
import { formatVnd } from '@/lib/money'

type MenuItemGroup = {
  id: number
  name: string
  min_select: number
  max_select: number
  choices: {
    id: number
    group_id: number
    name: string
    price_delta: number
    is_default: boolean
    is_available: boolean
    sort_order: number
  }[]
}

/**
 * C-17 — Chi tiết món (`/menu/:product_id`), ui-design §7.2.
 *  - Desktop hai cột (ảnh trái, thông tin/thao tác phải); mobile một cột.
 *  - Ảnh 4:3, `object-fit: contain` để không cắt mất combo/set.
 *  - Sticky bottom CTA trên mobile: stepper trái, Thêm phải, kèm tổng giá.
 *  - Món hết: xem được nhưng CTA disabled.
 */
export function C17ProductDetail() {
  const { productId } = useParams()
  const navigate = useNavigate()
  const { addLine } = useCart()

  const [state, setState] = useState<'loading' | 'success' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [fetchKey, setFetchKey] = useState(0)
  const [products, setProducts] = useState<Product[]>([])
  const [variantGroups, setVariantGroups] = useState<VariantGroup[]>([])
  const [variantChoices, setVariantChoices] = useState<VariantChoice[]>([])
  const [toppingSuggestions, setToppingSuggestions] = useState<ToppingSuggestion[]>([])
  const [choiceIds, setChoiceIds] = useState<number[]>([])
  const [toppingCounts, setToppingCounts] = useState<Record<number, number>>({})
  const [quantity, setQuantity] = useState(1)
  const [note, setNote] = useState('')
  const [addedDialogOpen, setAddedDialogOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    setState('loading')
    fetchMenuData()
      .then((data) => {
        if (cancelled) return
        setProducts(data.products)
        setVariantGroups(data.variantGroups)
        setVariantChoices(data.variantChoices)
        setToppingSuggestions(data.toppingSuggestions)
        setState('success')
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Không tải được món.')
        setState('error')
      })
    return () => {
      cancelled = true
    }
  }, [fetchKey])

  const id = Number(productId)
  const product = useMemo(
    () => products.find((item) => item.id === id) ?? null,
    [products, id],
  )

  const groups: MenuItemGroup[] = useMemo(
    () =>
      variantGroups
        .filter((g) => g.product_id === id)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((g) => ({
          id: g.id,
          name: g.name,
          min_select: g.min_select,
          max_select: g.max_select,
          choices: variantChoices
            .filter((c) => c.group_id === g.id)
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((c) => ({
              id: c.id,
              group_id: c.group_id,
              name: c.name,
              price_delta: c.price_delta,
              is_default: c.is_default,
              is_available: c.is_available,
              sort_order: c.sort_order,
            })),
        })),
    [variantGroups, variantChoices, id],
  )

  // Chọn sẵn lựa chọn mặc định khi món đổi.
  useEffect(() => {
    const defaults = groups.flatMap((g) =>
      g.choices.filter((c) => c.is_default && c.is_available).map((c) => c.id),
    )
    setChoiceIds(defaults)
    setToppingCounts({})
    setQuantity(1)
    setNote('')
  }, [groups])

  const toppings = useMemo(() => {
    const ids = toppingSuggestions.filter((t) => t.product_id === id).map((t) => t.topping_id)
    return products.filter((p) => ids.includes(p.id))
  }, [toppingSuggestions, products, id])

  const toggleChoice = useCallback(
    (choiceId: number) => {
      setChoiceIds((prev) => {
        const group = groups.find((g) => g.choices.some((c) => c.id === choiceId))
        if (!group) return prev
        if (prev.includes(choiceId)) return prev.filter((x) => x !== choiceId)
        const groupIds = new Set(group.choices.map((c) => c.id))
        if (group.max_select === 1) {
          return [...prev.filter((x) => !groupIds.has(x)), choiceId]
        }
        const chosen = group.choices.filter((c) => prev.includes(c.id)).length
        if (chosen >= group.max_select) return prev
        return [...prev, choiceId]
      })
    },
    [groups],
  )

  const changeTopping = useCallback((toppingId: number, delta: number) => {
    setToppingCounts((prev) => {
      const next = { ...prev }
      const value = (next[toppingId] ?? 0) + delta
      if (value <= 0) delete next[toppingId]
      else next[toppingId] = value
      return next
    })
  }, [])

  /** Nhóm bắt buộc còn thiếu lựa chọn. */
  const missingGroups = useMemo(() => {
    const chosen = new Set(choiceIds)
    return groups
      .filter((group) => {
        const selected = group.choices.filter((c) => chosen.has(c.id))
        if (selected.length > 0) return selected.length < group.min_select
        const hasDefault =
          group.max_select === 1 && group.choices.some((c) => c.is_default && c.is_available)
        return group.min_select > 0 && !hasDefault
      })
      .map((group) => group.name)
  }, [groups, choiceIds])

  /** Lựa chọn đã chốt (kèm mặc định cho nhóm chưa chọn). */
  const resolved = useMemo(() => {
    const chosen = new Set(choiceIds)
    const out: VariantChoice[] = []
    for (const group of groups) {
      const selected = group.choices.filter((c) => chosen.has(c.id))
      if (selected.length === 0) {
        if (group.max_select === 1) {
          const fallback = group.choices.find((c) => c.is_default && c.is_available)
          if (fallback) {
            out.push(fallback as unknown as VariantChoice)
            continue
          }
        }
        if (group.min_select > 0) return null
      } else {
        if (selected.length < group.min_select || selected.length > group.max_select) return null
        out.push(...(selected as unknown as VariantChoice[]))
      }
    }
    return out
  }, [groups, choiceIds])

  const unitPrice = product
    ? Math.max(0, product.base_price + (resolved ?? []).reduce((s, c) => s + c.price_delta, 0)) +
      toppings.reduce((s, t) => s + t.base_price * (toppingCounts[t.id] ?? 0), 0)
    : 0

  const canAdd = Boolean(product) && Boolean(product?.is_available) && resolved !== null

  const onAdd = () => {
    if (!product || !resolved || !canAdd) return
    addLine({
      productId: product.id,
      name: product.name,
      unit: product.unit,
      imageUrl: product.image_url,
      basePrice: product.base_price,
      choices: [
        ...resolved.map((choice) => ({
          id: choice.id,
          name: choice.name,
          priceDelta: choice.price_delta,
          kind: 'variant' as const,
        })),
        ...Object.entries(toppingCounts).flatMap(([rawId, count]) => {
          if (count <= 0) return []
          const topping = products.find((p) => p.id === Number(rawId))
          if (!topping) return []
          return [
            {
              id: topping.id,
              name: topping.name,
              priceDelta: topping.base_price,
              kind: 'topping' as const,
              quantity: count,
            },
          ]
        }),
      ],
      quantity,
      note,
    })
    // Keep the product page open, but clear transient customization for the next item.
    setChoiceIds(
      groups.flatMap((group) =>
        group.choices.filter((choice) => choice.is_default && choice.is_available).map((choice) => choice.id),
      ),
    )
    setToppingCounts({})
    setQuantity(1)
    setNote('')
    setAddedDialogOpen(true)
  }

  if (state === 'loading') return <ScreenState state="loading" loadingLabel="Đang tải món…" />

  if (state === 'error') {
    return (
      <ScreenState
        state="error"
        errorMessage={error ?? 'Không tải được món.'}
        onRetry={() => {
          setState('loading')
          setError(null)
          setFetchKey((k) => k + 1)
        }}
      />
    )
  }

  if (!product) {
    return (
      <ScreenState
        state="empty"
        emptyTitle="Không tìm thấy món"
        emptyDescription="Món này có thể đã được ẩn hoặc xoá."
        emptyAction={
          <Button asChild variant="secondary">
            <NavLink to="/menu">Về Menu</NavLink>
          </Button>
        }
      />
    )
  }

  return (
    <div className="pdp">
      <button type="button" className="pdp__back" onClick={() => navigate(-1)}>
        <ChevronLeft aria-hidden="true" width={18} height={18} />
        Quay lại
      </button>

      <div className="pdp__layout">
        <div className="pdp__media">
          {product.image_url ? (
            <img src={product.image_url} alt={product.name} />
          ) : (
            <div className="pdp__placeholder">Ảnh</div>
          )}
        </div>

        <div className="pdp__info">
          <h1 className="pdp__title">{product.name}</h1>
          <p className="pdp__price">
            {formatVnd(unitPrice)}
            <span className="pdp__unit"> / {product.unit}</span>
          </p>
          <p className="pdp__desc">{product.description || 'Món ngon tại quán Như Ngọc Hồ.'}</p>

          {!product.is_available ? (
            <p className="pdp__flag">Món này đang hết. Chưa thêm vào giỏ được.</p>
          ) : null}

          {groups.map((group) => (
            <section key={group.id} className="variant-group">
              <h2 className="variant-group__title">{group.name}</h2>
              <div className="variant-group__choices">
                {group.choices.map((choice) => {
                  const selected = choiceIds.includes(choice.id)
                  return (
                    <label
                      key={choice.id}
                      className={`variant-choice ${selected ? 'selected' : ''} ${
                        !choice.is_available ? 'disabled' : ''
                      }`}
                    >
                      <input
                        type={group.max_select === 1 ? 'radio' : 'checkbox'}
                        name={`pdp-variant-${group.id}`}
                        value={String(choice.id)}
                        checked={selected}
                        disabled={!choice.is_available}
                        onChange={() => toggleChoice(choice.id)}
                      />
                      <span className="variant-choice__name">{choice.name}</span>
                      {choice.price_delta > 0 && (
                        <span className="variant-choice__delta">
                          +{formatVnd(choice.price_delta)}
                        </span>
                      )}
                    </label>
                  )
                })}
              </div>
              <p className="variant-group__note">
                Chọn từ {group.min_select} đến {group.max_select} lựa chọn.
              </p>
            </section>
          ))}

          {toppings.length > 0 ? (
            <section className="variant-group">
              <h2 className="variant-group__title">Topping gợi ý</h2>
              <div className="variant-group__choices">
                {toppings.map((topping) => {
                  const count = toppingCounts[topping.id] ?? 0
                  return (
                    <div key={topping.id} className={`topping-row ${count > 0 ? 'selected' : ''}`}>
                      <label className="topping-row__label">
                        <input
                          type="checkbox"
                          checked={count > 0}
                          onChange={() => changeTopping(topping.id, count > 0 ? -count : 1)}
                        />
                        <span className="variant-choice__name">{topping.name}</span>
                        <span className="variant-choice__delta">
                          +{formatVnd(topping.base_price)}
                        </span>
                      </label>
                      {count > 0 ? (
                        <span className="topping-row__qty">
                          <button
                            type="button"
                            className="topping-row__btn"
                            onClick={() => changeTopping(topping.id, -1)}
                            aria-label={`Bớt ${topping.name}`}
                          >
                            −
                          </button>
                          <span>{count}</span>
                          <button
                            type="button"
                            className="topping-row__btn"
                            onClick={() => changeTopping(topping.id, 1)}
                            aria-label={`Thêm ${topping.name}`}
                          >
                            +
                          </button>
                        </span>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            </section>
          ) : null}

          <section className="variant-group">
            <h2 className="variant-group__title">Ghi chú</h2>
            <textarea
              className="sheet__note"
              maxLength={200}
              rows={3}
              placeholder="Ví dụ: không cay, thêm sốt…"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              aria-label="Ghi chú cho món"
            />
          </section>

          {missingGroups.length > 0 ? (
            <p className="pdp__flag">Chọn đủ: {missingGroups.join(', ')}</p>
          ) : null}
        </div>
      </div>

      {/* Sticky CTA: mobile nằm trên Bottom Navigation; desktop vẫn dùng được. */}
      <div className="pdp__cta">
        <div className="sheet__qty">
          <button
            type="button"
            className="sheet__qty-btn"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            aria-label="Bớt một"
          >
            −
          </button>
          <span className="sheet__qty-value">{quantity}</span>
          <button
            type="button"
            className="sheet__qty-btn"
            onClick={() => setQuantity((q) => q + 1)}
            aria-label="Thêm một"
          >
            +
          </button>
        </div>
        <Button type="button" disabled={!canAdd} onClick={onAdd} className="pdp__add">
          Thêm — {formatVnd(unitPrice * quantity)}
        </Button>
      </div>

      {addedDialogOpen ? (
        <div className="pdp-added-overlay" onClick={() => setAddedDialogOpen(false)}>
          <section
            className="pdp-added-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pdp-added-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="pdp-added-title">Đã thêm vào giỏ hàng</h2>
            <p>{product.name} đã được thêm thành công.</p>
            <div className="pdp-added-dialog__actions">
              <Button type="button" variant="outline" onClick={() => setAddedDialogOpen(false)}>
                Tiếp tục chọn món
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setAddedDialogOpen(false)
                  navigate('/menu')
                }}
              >
                Xem thực đơn
              </Button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  )
}
