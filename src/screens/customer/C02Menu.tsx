import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LayoutGrid, List, Search, X } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { fetchMenuData, variantGroupsForProduct } from '@/data/menu'
import type {
  Category,
  Product,
  VariantChoice,
  VariantGroup,
  ToppingSuggestion,
} from '@/data/menu'
import { ScreenState } from '@/components/ScreenState'
import { MenuLoadingSkeleton } from '@/features/MenuLoadingSkeleton'
import { MenuItemSheet } from '@/features/MenuItemSheet'
import { ProductCard } from '@/features/ProductCard'
import { useCart } from '@/features/cart'
import { useFavorites } from '@/features/favorites'

const MENU_RETURN_STATE_KEY = 'nhungocho.menuReturnState'

type MenuReturnContext = {
  scrollTop: number | null
  activeCategory: number | null
}

function readMenuReturnContext(): MenuReturnContext {
  try {
    const stored = sessionStorage.getItem(MENU_RETURN_STATE_KEY)
    if (!stored) return { scrollTop: null, activeCategory: null }
    const parsed = JSON.parse(stored) as { scrollTop?: unknown; activeCategory?: unknown }
    return {
      scrollTop:
        typeof parsed.scrollTop === 'number' && Number.isFinite(parsed.scrollTop)
          ? Math.max(0, parsed.scrollTop)
          : null,
      activeCategory:
        typeof parsed.activeCategory === 'number' && Number.isInteger(parsed.activeCategory)
          ? parsed.activeCategory
          : null,
    }
  } catch {
    return { scrollTop: null, activeCategory: null }
  }
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLocaleLowerCase('vi')
}

export function C02Menu() {
  const { addLine } = useCart()
  const { isFavorite, toggleFavorite } = useFavorites()
  const [state, setState] = useState<'loading' | 'success' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [variantGroups, setVariantGroups] = useState<VariantGroup[]>([])
  const [variantChoices, setVariantChoices] = useState<VariantChoice[]>([])
  const [toppingSuggestions, setToppingSuggestions] = useState<ToppingSuggestion[]>([])
  const [returnContext] = useState(readMenuReturnContext)
  const [activeCategory, setActiveCategory] = useState<number | null>(returnContext.activeCategory)
  const [sheetProduct, setSheetProduct] = useState<Product | null>(null)
  const [sheetNote, setSheetNote] = useState('')
  // Topping → số lượng (spec C-03). Không có khoá nghĩa là chưa chọn.
  const [sheetToppingCounts, setSheetToppingCounts] = useState<Record<number, number>>({})
  const [searchParams, setSearchParams] = useSearchParams()
  const urlQuery = searchParams.get('q') ?? ''
  // Ô tìm giữ state cục bộ để cập nhật đồng bộ từng phím gõ. Không gán trực tiếp
  // value vào URL param: điều hướng của router là cập nhật bất đồng bộ, bộ gõ
  // tiếng Việt (Telex) sẽ bị reset chữ giữa chừng (vd. "mì" thành "miì").
  const [search, setSearch] = useState(urlQuery)
  const [composing, setComposing] = useState(false)
  const lastPushedQueryRef = useRef(urlQuery)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    try {
      return sessionStorage.getItem('nhungocho.menuViewMode') === 'list' ? 'list' : 'grid'
    } catch {
      return 'grid'
    }
  })
  const [sheetChoiceIds, setSheetChoiceIds] = useState<number[]>([])
  const [sheetQty, setSheetQty] = useState(1)
  const [fetchKey, setFetchKey] = useState(0)

  const categoryRefs = useRef<Record<number, HTMLElement>>({})
  /** Khối dính gồm ô tìm kiếm + thanh danh mục. */
  const toolbarRef = useRef<HTMLDivElement | null>(null)
  const chipsRowRef = useRef<HTMLElement | null>(null)
  const chipRefs = useRef<Record<number, HTMLButtonElement>>({})
  // Vùng cuộn thật của trang là `.app-shell__main`, không phải window.
  const scrollHostRef = useRef<HTMLElement | null>(null)
  // Đích cuộn khi bấm chip. Trong lúc đang bay tới đích, spy không được đổi
  // active (tránh nhảy qua các danh mục trung gian).
  const pendingJump = useRef<{ id: number; top: number; since: number } | null>(null)

  const setCategoryRef = useCallback(
    (catId: number) => (el: HTMLElement | null) => {
      if (el) categoryRefs.current[catId] = el
      else delete categoryRefs.current[catId]
    },
    [],
  )

  const setChipRef = useCallback(
    (catId: number) => (el: HTMLButtonElement | null) => {
      if (el) chipRefs.current[catId] = el
      else delete chipRefs.current[catId]
    },
    [],
  )

  /** Khoảng nhìn bị chiếm khi khối dính đầu = chiều cao thực của cả khối
   *  (ô tìm kiếm + thanh danh mục, gồm padding) + khe hở. Đo bằng `offsetHeight`
   *  để không phụ thuộc số cụ thể. */
  const stickyOffset = useCallback(() => {
    const block = toolbarRef.current
    return (block?.offsetHeight ?? 108) + 8
  }, [])

  /** Cuộn vùng nội dung tới đầu một danh mục, chừa thanh chip dính. */
  const scrollToCategory = useCallback(
    (catId: number) => {
      const el = categoryRefs.current[catId]
      const host = scrollHostRef.current
      if (!el || !host) return
      const top = Math.max(
        0,
        host.scrollTop +
          el.getBoundingClientRect().top -
          host.getBoundingClientRect().top -
          stickyOffset(),
      )
      pendingJump.current = { id: catId, top, since: Date.now() }
      setActiveCategory(catId)
      host.scrollTo({ top, behavior: 'smooth' })
    },
    [stickyOffset],
  )

  const pageRef = useCallback((el: HTMLElement | null) => {
    scrollHostRef.current = el?.closest<HTMLElement>('.app-shell__main') ?? null
  }, [])

  const pushQuery = useCallback((value: string) => {
    lastPushedQueryRef.current = value
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      if (value) next.set('q', value)
      else next.delete('q')
      return next
    }, { replace: true })
  }, [setSearchParams])

  const updateSearch = useCallback((value: string) => {
    setSearch(value)
  }, [])

  const clearSearch = useCallback(() => {
    setSearch('')
    pushQuery('')
  }, [pushQuery])

  // Chỉ đẩy từ khoá lên URL sau khi ngừng gõ / gõ IME xong, tránh mỗi phím gõ
  // kéo theo một lần điều hướng làm gián đoạn bộ gõ.
  useEffect(() => {
    if (composing || urlQuery === search || lastPushedQueryRef.current === search) return
    const timer = window.setTimeout(() => pushQuery(search), 200)
    return () => window.clearTimeout(timer)
  }, [composing, pushQuery, search, urlQuery])

  // URL đổi từ bên ngoài (back/forward, mở link có ?q=) thì đồng bộ lại ô tìm.
  useEffect(() => {
    if (urlQuery === lastPushedQueryRef.current) return
    lastPushedQueryRef.current = urlQuery
    setSearch(urlQuery)
  }, [urlQuery])

  useEffect(() => {
    try {
      sessionStorage.setItem('nhungocho.menuViewMode', viewMode)
    } catch {
      // Ignore unavailable session storage; the view remains usable in memory.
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

  const orderedCategories = useMemo(
    () => [...categories].sort((a, b) => a.sort_order - b.sort_order),
    [categories],
  )

  const saveMenuReturnContext = useCallback(() => {
    try {
      sessionStorage.setItem(
        MENU_RETURN_STATE_KEY,
        JSON.stringify({
          scrollTop: scrollHostRef.current?.scrollTop ?? 0,
          activeCategory,
        }),
      )
    } catch {
      // Keep navigation usable when session storage is unavailable.
    }
  }, [activeCategory])

  useEffect(() => {
    if (state !== 'success' || returnContext.scrollTop === null) return
    try {
      sessionStorage.removeItem(MENU_RETURN_STATE_KEY)
    } catch {
      // Ignore unavailable session storage.
    }
    requestAnimationFrame(() => {
      if (scrollHostRef.current) scrollHostRef.current.scrollTop = returnContext.scrollTop ?? 0
    })
  }, [state, returnContext.scrollTop])

  // Scroll spy tính theo vị trí cuộn của container nội dung: danh mục đang ở sát
  // mép trên (dưới thanh chip dính) là danh mục active.
  useEffect(() => {
    if (state !== 'success') return
    const host = scrollHostRef.current
    if (!host) return
    let frame = 0

    const pick = () => {
      frame = 0
      // Đang bay tới đích do bấm chip: giữ nguyên active đã chọn; khi tới nơi
      // (sai số 2px) thì nhả khoá và trả quyền cho spy.
      const jump = pendingJump.current
      if (jump) {
        const arrived = Math.abs(host.scrollTop - jump.top) <= 2
        // Hết 1,2s coi như đã dừng (danh mục cuối không thể cuộn tới đúng đích).
        const timedOut = Date.now() - jump.since > 1200
        if (!arrived && !timedOut) return
        pendingJump.current = null
      }
      const hostTop = host.getBoundingClientRect().top
      const line = hostTop + stickyOffset() + 4
      let current = orderedCategories[0]?.id ?? null
      for (const category of orderedCategories) {
        const el = categoryRefs.current[category.id]
        if (!el) continue
        if (el.getBoundingClientRect().top <= line) current = category.id
        else break
      }
      // Cuối vùng cuộn: luôn chọn danh mục cuối để không kẹt ở danh mục trước.
      const atBottom = host.scrollTop + host.clientHeight >= host.scrollHeight - 8
      const last = orderedCategories[orderedCategories.length - 1]
      if (atBottom && last) current = last.id

      setActiveCategory((prev) => (prev === current ? prev : current))
    }

    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(pick)
    }

    pick()
    host.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      host.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [state, orderedCategories, stickyOffset])

  // Đưa chip đang active vào giữa thanh chips, không để nằm sát mép.
  useEffect(() => {
    if (activeCategory === null) return
    const chip = chipRefs.current[activeCategory]
    const row = chipsRowRef.current
    if (!chip || !row) return
    const target =
      chip.offsetLeft - row.clientWidth / 2 + chip.offsetWidth / 2
    row.scrollTo({ left: Math.max(0, target), behavior: 'smooth' })
  }, [activeCategory])

  const productVariants = useCallback(
    (product: Product) => {
      return variantGroupsForProduct(variantGroups, product).map((g) => ({
        id: g.id,
        name: g.name,
        min_select: g.min_select,
        max_select: g.max_select,
        sort_order: g.sort_order,
        choices: variantChoices
          .filter((c) => c.group_id === g.id)
          .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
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

  /** Giá thấp nhất của món và có nhiều mức giá không (spec C-02: "từ X").
   *  Giá thấp nhất = giá gốc + chênh lệch nhỏ nhất của nhóm một-lựa-chọn. */
  const priceInfo = useCallback(
    (product: Product) => {
      const groups = productVariants(product)
      const oneChoiceGroups = groups.filter((g) => g.max_select === 1 && g.min_select > 0)
      if (oneChoiceGroups.length === 0) {
        return { from: product.base_price, multiple: false }
      }
      const minExtra = oneChoiceGroups.reduce((sum, group) => {
        const available = group.choices.filter((c) => c.is_available)
        if (available.length === 0) return sum
        return sum + Math.min(...available.map((c) => c.price_delta))
      }, 0)
      const maxExtra = oneChoiceGroups.reduce((sum, group) => {
        const available = group.choices.filter((c) => c.is_available)
        if (available.length === 0) return sum
        return sum + Math.max(...available.map((c) => c.price_delta))
      }, 0)
      return {
        from: Math.max(0, product.base_price + minExtra),
        multiple: maxExtra > minExtra,
      }
    },
    [productVariants],
  )

  const addToCart = useCallback(
    (
      product: Product,
      choiceIds: number[],
      toppingCounts: Record<number, number>,
      quantity: number,
      note: string,
    ) => {
      const groups = productVariants(product)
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
          // Topping là sản phẩm bán riêng, có số lượng riêng.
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
      return true
    },
    [addLine, productVariants, products],
  )

  const openSheet = useCallback((product: Product) => {
    setSheetProduct(product)
    const groups = productVariants(product)
    const defaults = groups.flatMap((g) =>
      g.choices.filter((c) => c.is_default && c.is_available).map((c) => c.id),
    )
    setSheetChoiceIds(defaults)
    setSheetToppingCounts({})
    setSheetQty(1)
    setSheetNote('')
  }, [productVariants, setSheetChoiceIds, setSheetToppingCounts, setSheetQty, setSheetNote])

  const closeSheet = useCallback(() => setSheetProduct(null), [])

  /** Trả lựa chọn của sheet về mặc định sau khi thêm, để lần mở sau không dính lựa chọn cũ. */
  const resetSheet = useCallback(() => {
    setSheetChoiceIds([])
    setSheetToppingCounts({})
    setSheetQty(1)
    setSheetNote('')
  }, [setSheetChoiceIds, setSheetToppingCounts, setSheetQty, setSheetNote])

  /** Tăng/giảm số lượng một topping. Về 0 thì bỏ khỏi map (chưa chọn). */
  const changeToppingCount = useCallback((toppingId: number, delta: number) => {
    setSheetToppingCounts((prev) => {
      const next = { ...prev }
      const value = (next[toppingId] ?? 0) + delta
      if (value <= 0) delete next[toppingId]
      else next[toppingId] = value
      return next
    })
  }, [])

  // `productVariants` trả mảng mới mỗi lần gọi; memo lại để `toggleChoice`
  // không bị tạo lại liên tục (và không làm hỏng danh tính phụ thuộc).
  const sheetGroups = useMemo(
    () => (sheetProduct ? productVariants(sheetProduct) : []),
    [sheetProduct, productVariants],
  )

  /** Bật/tắt một lựa chọn. Giới hạn chỉ áp trong CÙNG nhóm: nhóm `max_select = 1`
   *  thay lựa chọn của chính nó, không được xoá lựa chọn của nhóm khác
   *  (ví dụ chọn Size không được làm mất Sốt). */
  const toggleChoice = useCallback(
    (choiceId: number) => {
      setSheetChoiceIds((prev) => {
        const group = sheetGroups.find((g) => g.choices.some((c) => c.id === choiceId))
        if (!group) return prev

        // Bấm lại mục đang chọn thì bỏ chọn (nhóm không bắt buộc được bỏ trống).
        if (prev.includes(choiceId)) return prev.filter((id) => id !== choiceId)

        const groupIds = new Set(group.choices.map((c) => c.id))
        if (group.max_select === 1) {
          // Chỉ thay trong nhóm này; giữ nguyên mọi nhóm khác.
          return [...prev.filter((id) => !groupIds.has(id)), choiceId]
        }

        const chosenInGroup = group.choices.filter((c) => prev.includes(c.id)).length
        if (chosenInGroup >= group.max_select) return prev
        return [...prev, choiceId]
      })
    },
    [sheetGroups],
  )

  /** Nhóm variant chưa chọn đủ (spec C-03): dùng để khoá nút Thêm và báo nhóm thiếu. */
  const sheetMissingGroups = (() => {
    const chosenMap = new Set(sheetChoiceIds)
    return sheetGroups
      .filter((group) => {
        const selected = group.choices.filter((c) => chosenMap.has(c.id))
        if (selected.length > 0) return selected.length < group.min_select
        // Chưa chọn gì: nhóm một-lựa-chọn có mặc định thì coi như đã chọn.
        const hasDefault =
          group.max_select === 1 &&
          group.choices.some((c) => c.is_default && c.is_available)
        return group.min_select > 0 && !hasDefault
      })
      .map((group) => group.name)
  })()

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
  const sheetToppingTotal = sheetToppings.reduce(
    (sum, topping) => sum + topping.base_price * (sheetToppingCounts[topping.id] ?? 0),
    0,
  )
  const sheetLineTotal = sheetUnitPrice * sheetQty + sheetToppingTotal

  const normalizedSearch = normalizeSearchText(search.trim())
  const searchResults = useMemo(
    () =>
      normalizedSearch
        ? products.filter((product) => normalizeSearchText(product.name).includes(normalizedSearch))
        : products,
    [products, normalizedSearch],
  )

  // Danh mục rỗng được ẩn; truy vấn tìm kiếm được trình bày thành một danh sách riêng.
  const visibleSections = useMemo(
    () =>
      orderedCategories
        .map((category) => ({
          category,
          items: searchResults.filter((product) => product.category_id === category.id),
        }))
        .filter((section) => section.items.length > 0),
    [orderedCategories, searchResults],
  )

  const renderProductCard = useCallback(
    (product: Product) => {
      const info = priceInfo(product)
      return (
        <ProductCard
          key={product.id}
          product={product}
          view={viewMode}
          onAdd={openSheet}
          fromPrice={info.from}
          hasMultiplePrices={info.multiple}
          isFavorite={isFavorite(product.id)}
          onToggleFavorite={toggleFavorite}
          onProductNavigate={saveMenuReturnContext}
        />
      )
    },
    [priceInfo, viewMode, openSheet, isFavorite, toggleFavorite, saveMenuReturnContext],
  )

  if (state === 'loading') {
    return (
      <div className="menu-loading-state" role="status" aria-live="polite">
        <span className="sr-only">Đang tải thực đơn…</span>
        <MenuLoadingSkeleton />
      </div>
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
        <section className="menu-page" aria-label="Thực đơn" ref={pageRef}>
          <div className="menu-page__header">
            <h1 className="menu-page__title">Menu</h1>
            <p className="menu-page__subtitle">Chọn món, tuỳ chỉnh và thêm vào giỏ hàng.</p>
          </div>

          <div className="menu-search" role="search">
            <Search aria-hidden="true" />
            <label className="sr-only" htmlFor="menu-search-input">Tìm món trên toàn menu</label>
            <input
              id="menu-search-input"
              type="search"
              value={search}
              onChange={(event) => updateSearch(event.target.value)}
              onCompositionStart={() => setComposing(true)}
              onCompositionEnd={(event) => {
                setComposing(false)
                updateSearch(event.currentTarget.value)
              }}
              placeholder="Tìm món trên toàn menu"
              autoComplete="off"
            />
            {search ? (
              <button
                className="menu-search__clear"
                type="button"
                aria-label="Xóa từ khóa tìm kiếm"
                onClick={clearSearch}
              >
                <X aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {/* Danh mục và chế độ xem luôn dính cùng nhau khi cuộn menu. */}
          <div className="menu-toolbar" ref={toolbarRef}>
            <div className="menu-toolbar__category-row">
              {search.trim() ? (
                <p className="menu-search-results-count" aria-live="polite">
                  {searchResults.length} kết quả
                </p>
              ) : (
                <nav
                  className="menu-categories"
                  aria-label="Danh mục"
                  ref={chipsRowRef}
                >
                  {orderedCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      ref={setChipRef(cat.id)}
                      className={`category-chip ${activeCategory === cat.id ? 'active' : ''}`}
                      aria-current={activeCategory === cat.id ? 'true' : undefined}
                      onClick={() => {
                        setActiveCategory(cat.id)
                        scrollToCategory(cat.id)
                      }}
                    >
                      {cat.name}
                    </button>
                  ))}
                </nav>
              )}
              <button
                type="button"
                className="menu-view-toggle"
                aria-label={viewMode === 'grid' ? 'Chuyển sang dạng danh sách' : 'Chuyển sang dạng lưới'}
                onClick={() => setViewMode((mode) => (mode === 'grid' ? 'list' : 'grid'))}
              >
                {viewMode === 'grid' ? <List aria-hidden="true" /> : <LayoutGrid aria-hidden="true" />}
              </button>
            </div>
          </div>

          {/* Mỗi danh mục một section; bấm chip cuộn mượt tới đầu section. */}
          <div className="menu-sections">
            {visibleSections.length === 0 ? (
              <div className="menu-empty" role="status" aria-live="polite">
                <p>
                  {products.length === 0
                    ? 'Thực đơn hiện chưa có món.'
                    : 'Không tìm thấy món nào khớp với từ khóa.'}
                </p>
                {search && products.length > 0 ? (
                  <button className="button button--secondary" type="button" onClick={clearSearch}>
                    Xóa tìm kiếm
                  </button>
                ) : null}
              </div>
            ) : (
              search.trim() ? (
                <section className="menu-section" aria-label="Kết quả tìm kiếm">
                  <h2 className="category-heading">Kết quả tìm kiếm</h2>
                  <div className={`menu-grid${viewMode === 'list' ? ' menu-grid--list' : ''}`}>
                    {searchResults.map(renderProductCard)}
                  </div>
                </section>
              ) : (
                visibleSections.map(({ category, items }) => (
                  <section
                    key={category.id}
                    ref={setCategoryRef(category.id)}
                    id={`category-${category.id}`}
                    className="menu-section"
                  >
                    <h2 className="category-heading">{category.name}</h2>
                    <div className={`menu-grid${viewMode === 'list' ? ' menu-grid--list' : ''}`}>
                      {items.map(renderProductCard)}
                    </div>
                  </section>
                ))
              )
            )}
          </div>
        </section>

        {sheetProduct && (
          <MenuItemSheet
            product={sheetProduct}
            groups={sheetGroups}
            toppings={sheetToppings}
            choiceIds={sheetChoiceIds}
            toppingCounts={sheetToppingCounts}
            quantity={sheetQty}
            note={sheetNote}
            resolved={sheetResolved}
            missingGroups={sheetMissingGroups}
            lineTotal={sheetLineTotal}
            onToggleChoice={toggleChoice}
            onToppingCount={changeToppingCount}
            onQuantityChange={setSheetQty}
            onNoteChange={setSheetNote}
            onClose={closeSheet}
            onAdd={() => {
              const added = addToCart(
                sheetProduct,
                sheetChoiceIds,
                sheetToppingCounts,
                sheetQty,
                sheetNote,
              )
              if (added) {
                toast.success('Đã thêm vào giỏ hàng', { duration: 3000 })
                resetSheet()
              }
              closeSheet()
            }}
          />
        )}
      </>
    </ScreenState>
  )
}
