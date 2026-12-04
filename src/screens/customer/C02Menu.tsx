import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { formatVnd } from '@/lib/money'
import { fetchMenuData } from '@/data/menu'
import type { Category, Product, VariantChoice, VariantGroup, ToppingSuggestion } from '@/data/menu'
import { ScreenState } from '@/components/ScreenState'
import { MenuItemSheet } from '@/features/MenuItemSheet'
import { ProductDetailDialog } from '@/features/ProductDetailDialog'
import { MenuCatalog, type MenuGroup } from '@/features/MenuCatalog'
import { MenuControls, type MenuView } from '@/features/MenuControls'
import { MenuLoadingSkeleton } from '@/features/MenuLoadingSkeleton'
import { useCart } from '@/data/cart'
function normalizeSearch(value: string) {
  return value
    .trim()
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
}

export function C02Menu() {
  const [searchParams, setSearchParams] = useSearchParams()
  const searchQuery = searchParams.get('q') ?? ''
  const normalizedQuery = normalizeSearch(searchQuery)
  const [state, setState] = useState<'loading' | 'success' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [variantGroups, setVariantGroups] = useState<VariantGroup[]>([])
  const [variantChoices, setVariantChoices] = useState<VariantChoice[]>([])
  const [toppingSuggestions, setToppingSuggestions] = useState<ToppingSuggestion[]>([])
  const [activeCategory, setActiveCategory] = useState<number | 'other' | null>(null)
  const [sheetProduct, setSheetProduct] = useState<Product | null>(null)
  const [detailProduct, setDetailProduct] = useState<Product | null>(null)
  const { count: cartQuantity, subtotal: cartTotal, setReceiptOpen, addItem: addCartItem } = useCart()
  const [sheetChoiceIds, setSheetChoiceIds] = useState<number[]>([])
  const [sheetQty, setSheetQty] = useState(1)
  const [sheetToppingQuantities, setSheetToppingQuantities] = useState<Record<number, number>>({})
  const [sheetNote, setSheetNote] = useState('')
  const [fetchKey, setFetchKey] = useState(0)
  const [viewMode, setViewMode] = useState<MenuView>(() => {
    try {
      return window.localStorage.getItem('customer-menu-view') === 'list' ? 'list' : 'grid'
    } catch {
      return 'grid'
    }
  })
  const categoryRefs = useRef<Record<string, HTMLElement>>({})
  const menuSectionsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    try {
      window.localStorage.setItem('customer-menu-view', viewMode)
    } catch {
      // Preference persistence is optional when storage is unavailable.
    }
  }, [viewMode])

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

  const productVariants = useCallback((productId: number) => {
    return variantGroups
      .filter((group) => group.product_id === productId)
      .map((group) => ({
        id: group.id,
        name: group.name,
        min_select: group.min_select,
        max_select: group.max_select,
        sort_order: group.sort_order,
        choices: variantChoices
          .filter((choice) => choice.group_id === group.id)
          .map((choice) => ({
            id: choice.id,
            group_id: choice.group_id,
            name: choice.name,
            price_delta: choice.price_delta,
            is_default: choice.is_default,
            is_available: choice.is_available,
            sort_order: choice.sort_order,
          })),
      }))
  }, [variantGroups, variantChoices])

  const productToppings = useCallback((productId: number) => {
    const toppingIds = toppingSuggestions
      .filter((suggestion) => suggestion.product_id === productId)
      .map((suggestion) => suggestion.topping_id)
    return products.filter((product) => toppingIds.includes(product.id))
  }, [toppingSuggestions, products])

  const visibleCategories = useMemo(
    () => categories.filter((category) => products.some((product) => product.category_id === category.id)),
    [categories, products],
  )
  const menuGroups = useMemo<MenuGroup[]>(() => {
    const grouped: MenuGroup[] = visibleCategories.map((category) => ({
      id: category.id,
      name: category.name,
      products: products.filter((product) => product.category_id === category.id),
    }))
    const groupedIds = new Set(visibleCategories.map((category) => category.id))
    const ungrouped = products.filter((product) => product.category_id === null || !groupedIds.has(product.category_id))
    if (ungrouped.length > 0) grouped.push({ id: 'other', name: 'Khác', products: ungrouped })
    return grouped
  }, [visibleCategories, products])
  const searchResults = useMemo(() => {
    if (!normalizedQuery) return []
    return products.filter((product) => normalizeSearch(product.name).includes(normalizedQuery))
  }, [products, normalizedQuery])

  const scrollSpy = useCallback((entries: IntersectionObserverEntry[]) => {
    const nearest = entries
      .filter((entry) => entry.isIntersecting)
      .sort((a, b) => Math.abs(a.boundingClientRect.top - 120) - Math.abs(b.boundingClientRect.top - 120))[0]
    const id = nearest?.target.getAttribute('data-category-id')
    if (id === 'other') setActiveCategory('other')
    else if (id) setActiveCategory(Number(id))
  }, [])

  useEffect(() => {
    if (state !== 'success' || normalizedQuery) return
    const sections = Object.values(categoryRefs.current)
    if (sections.length === 0) return
    const observer = new IntersectionObserver(scrollSpy, {
      rootMargin: '-96px 0px -65% 0px',
      threshold: 0,
    })
    sections.forEach((section) => observer.observe(section))
    return () => observer.disconnect()
  }, [scrollSpy, state, menuGroups, normalizedQuery])

  const selectCategory = useCallback((categoryId: number | 'other' | null) => {
    setActiveCategory(categoryId)
    const target = categoryId === null ? menuSectionsRef.current : categoryRefs.current[String(categoryId)]
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const setCategoryRef = useCallback((id: number | 'other') => (element: HTMLElement | null) => {
    if (element) categoryRefs.current[String(id)] = element
    else delete categoryRefs.current[String(id)]
  }, [])

  const addToCart = useCallback((product: Product, choiceIds: number[], quantity: number, toppingQuantities: Record<number, number>, note: string) => {
    const groups = productVariants(product.id)
    const chosenMap = new Set(choiceIds)
    const resolved: VariantChoice[] = []

    for (const group of groups) {
      const selectedInGroup = group.choices.filter((choice) => chosenMap.has(choice.id))
      if (selectedInGroup.some((choice) => !choice.is_available)) return
      if (selectedInGroup.length === 0) {
        if (group.max_select === 1) {
          const defaultChoice = group.choices.find((choice) => choice.is_default && choice.is_available)
          if (defaultChoice) {
            resolved.push(defaultChoice)
            continue
          }
        }
        if (group.min_select > 0) return
      } else {
        if (selectedInGroup.length < group.min_select || selectedInGroup.length > group.max_select) return
        resolved.push(...selectedInGroup)
      }
    }

    const toppings = productToppings(product.id)
      .filter((topping) => (toppingQuantities[topping.id] ?? 0) > 0)
      .map((topping) => ({ product: topping, quantity: toppingQuantities[topping.id] ?? 0 }))
    if (toppings.some(({ product: topping }) => !topping.is_available)) return
    addCartItem({ product, choices: resolved, toppings, quantity, note: note.trim() })
  }, [addCartItem, productVariants, productToppings])

  const openSheet = useCallback((product: Product) => {
    setSheetProduct(product)
    setSheetChoiceIds(productVariants(product.id).flatMap((group) =>
      group.choices.filter((choice) => choice.is_default && choice.is_available).map((choice) => choice.id),
    ))
    setSheetQty(1)
    setSheetToppingQuantities({})
    setSheetNote('')
  }, [productVariants])

  const sheetGroups = useMemo(() => sheetProduct ? productVariants(sheetProduct.id) : [], [sheetProduct, productVariants])
  const toggleChoice = useCallback((choiceId: number, groupId: number, groupMax: number) => {
    const groupChoiceIds = new Set(sheetGroups.find((group) => group.id === groupId)?.choices.map((choice) => choice.id) ?? [])
    setSheetChoiceIds((previous) => {
      if (previous.includes(choiceId)) return previous.filter((id) => id !== choiceId)
      const selectedCount = previous.filter((id) => groupChoiceIds.has(id)).length
      if (groupMax === 1) return [...previous.filter((id) => !groupChoiceIds.has(id)), choiceId]
      if (selectedCount >= groupMax) return previous
      return [...previous, choiceId]
    })
  }, [sheetGroups])

  const sheetResolved = useMemo(() => {
    if (!sheetProduct) return null
    const chosenMap = new Set(sheetChoiceIds)
    const resolved: VariantChoice[] = []
    for (const group of sheetGroups) {
      const selectedInGroup = group.choices.filter((choice) => chosenMap.has(choice.id))
      if (selectedInGroup.some((choice) => !choice.is_available)) return null
      if (selectedInGroup.length === 0) {
        if (group.max_select === 1) {
          const defaultChoice = group.choices.find((choice) => choice.is_default && choice.is_available)
          if (defaultChoice) {
            resolved.push(defaultChoice)
            continue
          }
        }
        if (group.min_select > 0) return null
      } else {
        if (selectedInGroup.length < group.min_select || selectedInGroup.length > group.max_select) return null
        resolved.push(...selectedInGroup)
      }
    }
    return resolved
  }, [sheetProduct, sheetChoiceIds, sheetGroups])

  const sheetUnitPrice = sheetProduct && sheetResolved
    ? Math.max(0, sheetProduct.base_price + sheetResolved.reduce((sum, choice) => sum + choice.price_delta, 0) +
      productToppings(sheetProduct.id).reduce((sum, topping) => sum + topping.base_price * (sheetToppingQuantities[topping.id] ?? 0), 0))
    : 0
  const sheetToppings = sheetProduct ? productToppings(sheetProduct.id) : []
  const detailChoices = detailProduct ? productVariants(detailProduct.id).map((group) => ({
    groupName: group.name,
    choices: group.choices.filter((choice) => choice.is_available).map((choice) => choice.name),
  })) : []
  const detailToppings = detailProduct ? productToppings(detailProduct.id) : []
  if (state === 'loading') {
    return <ScreenState state="loading" loadingLabel="Đang tải menu…" loadingContent={<MenuLoadingSkeleton />} />
  }

  if (state === 'error') {
    return (
      <ScreenState
        state="error"
        errorMessage={error ?? 'Không tải được menu.'}
        onRetry={() => {
          setState('loading')
          setError(null)
          setFetchKey((key) => key + 1)
        }}
      />
    )
  }

  if (products.length === 0) {
    return (
      <ScreenState
        state="empty"
        emptyTitle="Menu đang được cập nhật"
        emptyDescription="Hiện chưa có món nào để hiển thị. Vui lòng quay lại sau."
      />
    )
  }

  function updateSearch(value: string) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      if (value) next.set('q', value)
      else next.delete('q')
      return next
    }, { replace: true })
  }

  return (
    <ScreenState state="success">
      <section className="menu-page" aria-label="Thực đơn">
        <div className="menu-page__header">
          <div>
            <p className="menu-page__eyebrow">Như Ngọc Hồ · Món ngon mỗi ngày</p>
            <h1 className="menu-page__title">Thực đơn</h1>
            <p className="menu-page__subtitle">Chọn món yêu thích, xem thông tin và tuỳ chỉnh theo khẩu vị.</p>
          </div>
          <label className="menu-search menu-search--mobile">
            <Search aria-hidden="true" />
            <span className="sr-only">Tìm món trên toàn menu</span>
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => updateSearch(event.target.value)}
              placeholder="Tìm món trên toàn menu"
            />
            {searchQuery && (
              <button type="button" aria-label="Xoá tìm kiếm" onClick={() => updateSearch('')}>
                <X aria-hidden="true" />
              </button>
            )}
          </label>
        </div>

        <MenuControls
          groups={menuGroups}
          hasQuery={Boolean(normalizedQuery)}
          activeCategory={activeCategory}
          viewMode={viewMode}
          onSelectCategory={selectCategory}
          onViewModeChange={setViewMode}
        />

        <MenuCatalog
          groups={menuGroups}
          hasQuery={Boolean(normalizedQuery)}
          searchResults={searchResults}
          viewMode={viewMode}
          setCategoryRef={setCategoryRef}
          menuSectionsRef={menuSectionsRef}
          onAdd={openSheet}
          onViewDetails={setDetailProduct}
          onClearSearch={() => updateSearch('')}
        />

        {cartQuantity > 0 && (
          <button type="button" className="menu-cart-summary" onClick={() => setReceiptOpen(true)}>
            <span className="menu-cart-summary__count">Giỏ hàng · {cartQuantity} món</span>
            <span className="menu-cart-summary__total">{formatVnd(cartTotal)} · Xem hóa đơn</span>
          </button>
        )}

        {detailProduct && (
          <ProductDetailDialog
            key={detailProduct.id}
            product={detailProduct}
            choices={detailChoices}
            toppings={detailToppings}
            onClose={() => setDetailProduct(null)}
            onCustomize={(product) => {
              setDetailProduct(null)
              openSheet(product)
            }}
          />
        )}

        {sheetProduct && (
          <MenuItemSheet
            product={sheetProduct}
            groups={sheetGroups}
            toppings={sheetToppings}
            choiceIds={sheetChoiceIds}
            quantity={sheetQty}
            toppingQuantities={sheetToppingQuantities}
            note={sheetNote}
            onToppingQuantityChange={(productId, quantity) => setSheetToppingQuantities((current) => ({ ...current, [productId]: quantity }))}
            onNoteChange={setSheetNote}
            resolved={sheetResolved}
            unitPrice={sheetUnitPrice}
            onToggleChoice={toggleChoice}
            onQuantityChange={setSheetQty}
            onClose={() => setSheetProduct(null)}
            onAdd={() => {
              if (!sheetResolved) return
              addToCart(sheetProduct, sheetChoiceIds, sheetQty, sheetToppingQuantities, sheetNote)
              setSheetProduct(null)
            }}
          />
        )}
      </section>
    </ScreenState>
  )
}
