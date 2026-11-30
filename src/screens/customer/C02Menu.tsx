import { useCallback, useEffect, useRef, useState } from 'react'
import { formatVnd } from '@/lib/money'
import { fetchMenuData } from '@/data/menu'
import type {
  Category,
  Product,
  VariantChoice,
  VariantGroup,
  ToppingSuggestion,
} from '@/data/menu'
import { ScreenState } from '@/components/ScreenState'
import { MenuItemSheet } from '@/features/MenuItemSheet'
import { ProductCard } from '@/features/ProductCard'

type CartLine = {
  product: Product
  choices: VariantChoice[]
  quantity: number
}

export function C02Menu() {
  const [state, setState] = useState<'loading' | 'success' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [variantGroups, setVariantGroups] = useState<VariantGroup[]>([])
  const [variantChoices, setVariantChoices] = useState<VariantChoice[]>([])
  const [toppingSuggestions, setToppingSuggestions] = useState<ToppingSuggestion[]>([])
  const [activeCategory, setActiveCategory] = useState<number | null>(null)
  const [sheetProduct, setSheetProduct] = useState<Product | null>(null)
  const [cart, setCart] = useState<CartLine[]>([])
  const [sheetChoiceIds, setSheetChoiceIds] = useState<number[]>([])
  const [sheetQty, setSheetQty] = useState(1)
  const [fetchKey, setFetchKey] = useState(0)

  const categoryRefs = useRef<Record<number, HTMLElement>>({})

  const scrollSpy = useCallback(
    (entries: IntersectionObserverEntry[]) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          const id = entry.target.id
          if (id?.startsWith('category-')) {
            const catId = Number(id.replace('category-', ''))
            setActiveCategory(catId)
          } else if (id === 'category-all') {
            setActiveCategory(null)
          }
        }
      }
    },
    [],
  )

  useEffect(() => {
    const observer = new IntersectionObserver(scrollSpy, {
      root: null,
      rootMargin: '0px',
      threshold: 0.5,
    })
    document.querySelectorAll('section[id]').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [scrollSpy])

  const selectCategory = useCallback(
    (catId: number | null) => {
      setActiveCategory(catId)
      if (catId !== null) {
        requestAnimationFrame(() => {
          categoryRefs.current[catId]?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          })
        })
      }
    },
    [],
  )

  const setCategoryRef = useCallback(
    (catId: number) => (el: HTMLElement | null) => {
      if (el) categoryRefs.current[catId] = el
      else delete categoryRefs.current[catId]
    },
    [],
  )

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const data = await fetchMenuData()
        if (cancelled) return
        setCategories(data.categories)
        setProducts(data.products)
        setVariantGroups(data.variantGroups)
        setVariantChoices(data.variantChoices)
        setToppingSuggestions(data.toppingSuggestions)
        setState('success')
      } catch (err) {
        if (cancelled) return
        setState('error')
        setError(err instanceof Error ? err.message : 'Không tải được menu.')
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [fetchKey])

  const productVariants = useCallback(
    (productId: number) => {
      return variantGroups
        .filter((g) => g.product_id === productId)
        .map((g) => ({
          id: g.id,
          name: g.name,
          min_select: g.min_select,
          max_select: g.max_select,
          sort_order: g.sort_order,
          choices: variantChoices
            .filter((c) => c.group_id === g.id)
            .map((c) => ({
              id: c.id,
              group_id: c.group_id,
              name: c.name,
              price_delta: c.price_delta,
              is_default: c.is_default,
              is_available: c.is_available,
              sort_order: c.sort_order,
            })),
        }))
    },
    [variantGroups, variantChoices],
  )

  const productToppings = useCallback(
    (productId: number) => {
      const toppingIds = toppingSuggestions
        .filter((t) => t.product_id === productId)
        .map((t) => t.topping_id)
      return products.filter((p) => toppingIds.includes(p.id))
    },
    [toppingSuggestions, products],
  )

  const addToCart = useCallback(
    (product: Product, choiceIds: number[], quantity: number) => {
      const groups = productVariants(product.id)
      const chosenMap = new Set(choiceIds)
      const resolved: VariantChoice[] = []

      for (const group of groups) {
        const selectedInGroup = group.choices.filter((c) => chosenMap.has(c.id))
        for (const choice of selectedInGroup) {
          if (!choice.is_available) return
        }
        if (selectedInGroup.length === 0) {
          if (group.max_select === 1) {
            const defaultChoice = group.choices.find((c) => c.is_default && c.is_available)
            if (defaultChoice) {
              resolved.push(defaultChoice)
              continue
            }
          }
          if (group.min_select > 0) return
        } else {
          if (
            selectedInGroup.length < group.min_select ||
            selectedInGroup.length > group.max_select
          )
            return
          resolved.push(...selectedInGroup)
        }
      }

      setCart((prev) => {
        const choiceKey = JSON.stringify(resolved.map((c) => c.id).sort())
        const existing = prev.find(
          (l) =>
            l.product.id === product.id &&
            JSON.stringify(l.choices.map((c) => c.id).sort()) === choiceKey,
        )
        if (existing) {
          const next = prev.map((l) =>
            l === existing ? { ...l, quantity: l.quantity + quantity } : l,
          )
          return next.filter((l) => l.quantity > 0)
        }
        return [...prev, { product, choices: resolved, quantity }]
      })
    },
    [productVariants],
  )

  const openSheet = useCallback((product: Product) => {
    setSheetProduct(product)
    const groups = productVariants(product.id)
    const defaults = groups.flatMap((g) =>
      g.choices.filter((c) => c.is_default && c.is_available).map((c) => c.id),
    )
    setSheetChoiceIds(defaults)
    setSheetQty(1)
  }, [productVariants])

  const closeSheet = useCallback(() => setSheetProduct(null), [])

  const toggleChoice = useCallback(
    (choiceId: number, groupMax: number) => {
      setSheetChoiceIds((prev) => {
        const has = prev.includes(choiceId)
        if (has) return prev.filter((id) => id !== choiceId)
        const next = [...prev, choiceId]
        return groupMax === 1 ? [choiceId] : next
      })
    },
    [],
  )

  const sheetGroups = sheetProduct ? productVariants(sheetProduct.id) : []
  const sheetResolved = (() => {
    if (!sheetProduct) return null
    const chosenMap = new Set(sheetChoiceIds)
    const resolved: VariantChoice[] = []
    for (const group of sheetGroups) {
      const selectedInGroup = group.choices.filter((c) => chosenMap.has(c.id))
      if (selectedInGroup.length === 0) {
        if (group.max_select === 1) {
          const defaultChoice = group.choices.find((c) => c.is_default && c.is_available)
          if (defaultChoice) {
            resolved.push(defaultChoice)
            continue
          }
        }
        if (group.min_select > 0) return null
      } else {
        if (
          selectedInGroup.length < group.min_select ||
          selectedInGroup.length > group.max_select
        )
          return null
        resolved.push(...selectedInGroup)
      }
    }
    return resolved
  })()
  const sheetUnitPrice = sheetProduct && sheetResolved
    ? Math.max(0, sheetProduct.base_price + sheetResolved.reduce((s, c) => s + c.price_delta, 0))
    : 0
  const sheetToppings = sheetProduct ? productToppings(sheetProduct.id) : []

  if (state === 'loading') {
    return (
      <ScreenState state="loading" loadingLabel="Đang tải menu…" />
    )
  }

  if (state === 'error') {
    return (
      <ScreenState
        state="error"
        errorMessage={error ?? 'Không tải được menu.'}
        onRetry={() => {
          setState('loading')
          setError(null)
          setFetchKey((k) => k + 1)
        }}
      />
    )
  }

  return (
    <ScreenState state="success">
      <>
        <section className="menu-page" aria-label="Thực đơn">
          <div className="menu-page__header">
            <h1 className="menu-page__title">Menu</h1>
            <p className="menu-page__subtitle">Chọn món, tuỳ chỉnh và thêm vào giỏ hàng.</p>
          </div>

          <nav className="menu-categories" aria-label="Danh mục">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`category-chip ${activeCategory === cat.id ? 'active' : ''}`}
                onClick={() => selectCategory(cat.id)}
              >
                {cat.name}
              </button>
            ))}
          </nav>

          {/* Mốc đầu mỗi category: cuộn mượt tới đầu section khi bấm chip */}
          <div className="menu-sections">
            <section
              id="category-all"
              ref={(el) => {
                if (el) categoryRefs.current[0] = el
                else delete categoryRefs.current[0]
              }}
              className="menu-section"
            >
              <h2 className="category-heading">Tất cả</h2>
              <div className="menu-grid">
                {products.length === 0 ? (
                  <div className="menu-empty">
                    <p>Không có món nào.</p>
                  </div>
                ) : (
                  products.map((product) => (
                    <ProductCard key={product.id} product={product} onAdd={openSheet} />
                  ))
                )}
              </div>
            </section>
            {categories.map((cat) => {
              const catProducts = products.filter((p) => p.category_id === cat.id)
              return (
                <section
                  key={cat.id}
                  ref={setCategoryRef(cat.id)}
                  id={`category-${cat.id}`}
                  className="menu-section"
                >
                  <h2 className="category-heading">{cat.name}</h2>
                  <div className="menu-grid">
                    {catProducts.length === 0 ? (
                      <div className="menu-empty">
                        <p>Không có món trong danh mục này.</p>
                      </div>
                    ) : (
                      catProducts.map((product) => (
                        <ProductCard key={product.id} product={product} onAdd={openSheet} />
                      ))
                    )}
                  </div>
                </section>
              )
            })}
          </div>

          {cart.length > 0 && (
            <div className="menu-cart-summary">
              <span className="menu-cart-summary__count">
                Giỏ hàng ({cart.length})
              </span>
              <span className="menu-cart-summary__total">
                {formatVnd(
                  cart.reduce(
                    (sum, line) =>
                      sum +
                      Math.max(
                        0,
                        line.product.base_price +
                          line.choices.reduce((s, c) => s + c.price_delta, 0),
                      ) * line.quantity,
                    0,
                  )
                )}
              </span>
            </div>
          )}
        </section>

        {sheetProduct && (
          <MenuItemSheet
            product={sheetProduct}
            groups={sheetGroups}
            toppings={sheetToppings}
            choiceIds={sheetChoiceIds}
            quantity={sheetQty}
            resolved={sheetResolved}
            unitPrice={sheetUnitPrice}
            onToggleChoice={toggleChoice}
            onQuantityChange={setSheetQty}
            onClose={closeSheet}
            onAdd={() => {
              addToCart(sheetProduct, sheetChoiceIds, sheetQty)
              closeSheet()
            }}
          />
        )}
      </>
    </ScreenState>
  )
}
